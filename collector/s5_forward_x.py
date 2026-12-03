"""Step 5: Forward expansion on X via twscrape (laptop only, cookie-authenticated)."""

import asyncio
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import random
import sqlite3
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlparse

from collector import ROOT_DIR, load_config, resolve_path
from collector.cache import StopCollection, safe_filename
from collector.db import (
    get_case,
    get_case_posts,
    get_fetch_log,
    get_post,
    log_fetch,
    update_case_status,
    upsert_actor,
    upsert_post,
)
from collector.media import save_first_image
from collector.timeutil import normalize
from collector.urls import canonicalize


def select_key_tweets(conn: sqlite3.Connection, case_id: str, max_key: int = 5) -> List[Dict[str, Any]]:
    """Select seed + backward-chain tweets with >= 1 quote or >= 50 likes (max 5)."""
    cfg = load_config()
    min_likes = int(cfg["budgets"]["key_tweet_min_likes"])
    min_quotes = int(cfg["budgets"]["key_tweet_min_quotes"])

    case = get_case(conn, case_id)
    if not case:
        return []
    seed_id = f"x:{case['seed_tweet_id']}"
    posts = get_case_posts(conn, case_id)

    selected: List[Dict[str, Any]] = []
    seen = set()
    for p in posts:
        if p["post_id"] == seed_id:
            selected.append(p)
            seen.add(p["post_id"])
            break

    for p in posts:
        if len(selected) >= max_key:
            break
        if p["post_id"] in seen or p["platform"] != "x":
            continue
        if p.get("discovered_by") not in ("seed", "backward"):
            continue
        metrics = json.loads(p.get("metrics_json") or "{}")
        if int(metrics.get("quotes") or 0) >= min_quotes or int(metrics.get("likes") or 0) >= min_likes:
            selected.append(p)
            seen.add(p["post_id"])

    return selected[:max_key]


def _twscrape_tweet_to_dict(tweet: Any) -> Dict[str, Any]:
    """Convert a twscrape Tweet object (or dict) into a JSON-serializable dict."""
    if isinstance(tweet, dict):
        return tweet
    if hasattr(tweet, "model_dump"):
        return tweet.model_dump(mode="json")
    if hasattr(tweet, "dict"):
        return json.loads(json.dumps(tweet.dict(), default=str))
    return json.loads(json.dumps(tweet, default=str))


def _extract_twscrape_metrics(tdict: Dict[str, Any]) -> Dict[str, int]:
    """Extract normalized engagement metrics from a twscrape tweet dict."""
    return {
        "likes": int(tdict.get("likeCount") or tdict.get("favorite_count") or 0),
        "retweets": int(tdict.get("retweetCount") or tdict.get("retweet_count") or 0),
        "quotes": int(tdict.get("quoteCount") or tdict.get("quote_count") or 0),
        "replies": int(tdict.get("replyCount") or tdict.get("conversation_count") or 0),
        "views": int(tdict.get("viewCount") or tdict.get("views") or 0),
    }


def _enrich_quoted_post_and_actor(
    conn: sqlite3.Connection,
    quoted_tweet: Dict[str, Any],
    case_id: Optional[str],
    raw_ref: Optional[str] = None,
) -> Tuple[bool, bool]:
    """Backfill missing metrics and actor follower metadata on an existing post from a twscrape tweet dict."""
    if not isinstance(quoted_tweet, dict):
        return False, False
    qid = str(quoted_tweet.get("id") or quoted_tweet.get("id_str") or "")
    if not qid:
        return False, False
    post_id = f"x:{qid}"
    post = get_post(conn, post_id)
    if not post or (case_id is not None and post.get("case_id") != case_id):
        return False, False

    post_updated = False
    existing_metrics = json.loads(post.get("metrics_json") or "{}")
    if existing_metrics.get("status") != "missing":
        new_metrics = _extract_twscrape_metrics(quoted_tweet)
        merged = {
            k: max(int(existing_metrics.get(k) or 0), int(new_metrics.get(k) or 0))
            for k in ("likes", "retweets", "quotes", "replies", "views")
        }
        if any(merged[k] != int(existing_metrics.get(k) or 0) for k in merged):
            conn.execute(
                "UPDATE posts SET metrics_json = ? WHERE post_id = ?",
                (json.dumps(merged, ensure_ascii=False), post_id),
            )
            post_updated = True

    actor_updated = False
    actor_id = post.get("actor_id")
    qu = quoted_tweet.get("user") or {}
    if actor_id and isinstance(qu, dict):
        actor = conn.execute("SELECT * FROM actors WHERE actor_id = ?", (actor_id,)).fetchone()
        if actor:
            followers = qu.get("followersCount")
            if followers is None:
                followers = qu.get("followers_count")
            cfg = load_config()
            threshold = int(cfg["export"]["private_account_follower_threshold"])
            old_followers = actor["followers"]
            new_followers = (
                max(int(old_followers or 0), int(followers))
                if followers is not None
                else old_followers
            )
            is_public = 1 if (
                actor["is_media_or_public"]
                or (new_followers is not None and int(new_followers) >= threshold)
                or qu.get("verified")
                or qu.get("blue")
            ) else 0
            if new_followers != old_followers or is_public != int(actor["is_media_or_public"] or 0):
                conn.execute(
                    "UPDATE actors SET followers = ?, is_media_or_public = ? WHERE actor_id = ?",
                    (new_followers, is_public, actor_id),
                )
                actor_updated = True

    if post_updated or actor_updated:
        conn.commit()
    return post_updated, actor_updated


def backfill_metrics_from_raw(
    conn: sqlite3.Connection,
    raw_dir: Optional[Path] = None,
) -> Tuple[int, int]:
    """Re-scan cached twscrape JSONs on disk to backfill metrics and followers on existing posts/actors."""
    if raw_dir is None:
        cfg = load_config()
        raw_dir = resolve_path(cfg["paths"]["raw_dir"])

    updated_posts = 0
    updated_actors = 0
    for kind in ("twscrape_search", "twscrape_detail"):
        folder = raw_dir / kind
        if not folder.exists():
            continue
        for json_path in sorted(folder.glob("*.json")):
            try:
                items = json.loads(json_path.read_text(encoding="utf-8"))
            except Exception:
                continue
            if not isinstance(items, list):
                continue
            for tw in items:
                if not isinstance(tw, dict):
                    continue
                p_upd, a_upd = _enrich_quoted_post_and_actor(conn, tw, case_id=None)
                if p_upd:
                    updated_posts += 1
                if a_upd:
                    updated_actors += 1
                qt = tw.get("quotedTweet") or tw.get("quoted_tweet") or {}
                if isinstance(qt, dict) and qt:
                    qp_upd, qa_upd = _enrich_quoted_post_and_actor(conn, qt, case_id=None)
                    if qp_upd:
                        updated_posts += 1
                    if qa_upd:
                        updated_actors += 1
    return updated_posts, updated_actors


def store_twscrape_tweet(
    conn: sqlite3.Connection,
    tdict: Dict[str, Any],
    case_id: str,
    discovered_by: str,
    raw_ref: Optional[str] = None,
    raw_dir: Optional[Path] = None,
    media_dir: Optional[Path] = None,
    download_media: bool = True,
) -> Optional[Dict[str, Any]]:
    """Parse a twscrape tweet dict into posts and actors tables."""
    tid = str(tdict.get("id") or tdict.get("id_str") or "")
    if not tid:
        return None
    post_id = f"x:{tid}"

    user = tdict.get("user") or {}
    uid = str(user.get("id") or user.get("id_str") or user.get("username") or "unknown")
    actor_id = f"x:{uid}"
    followers = user.get("followersCount")
    if followers is None:
        followers = user.get("followers_count")

    cfg = load_config()
    threshold = int(cfg["export"]["private_account_follower_threshold"])
    is_public = 1 if (
        (followers is not None and int(followers) >= threshold)
        or user.get("verified")
        or user.get("blue")
    ) else 0

    handle = user.get("username") or user.get("screen_name")
    upsert_actor(
        conn,
        {
            "actor_id": actor_id,
            "platform": "x",
            "handle": handle,
            "display_name": user.get("displayname") or user.get("name"),
            "followers": int(followers) if followers is not None else None,
            "is_media_or_public": is_public,
            "raw_ref": raw_ref,
        },
    )

    created_raw = tdict.get("date") or tdict.get("created_at")
    created_ms, created_iso = (None, None)
    if created_raw:
        created_ms, created_iso = normalize(created_raw)

    outbound_urls: List[str] = []
    for link in tdict.get("links") or []:
        u = link.get("url") if isinstance(link, dict) else str(link)
        if u:
            cu = canonicalize(u, conn=conn, unwrap=True, raw_dir=raw_dir)
            if cu and cu not in outbound_urls:
                outbound_urls.append(cu)

    quoted_tweet = tdict.get("quotedTweet") or tdict.get("quoted_tweet") or {}
    quoted_id = None
    if isinstance(quoted_tweet, dict) and (quoted_tweet.get("id") or quoted_tweet.get("id_str")):
        quoted_id = f"x:{quoted_tweet.get('id') or quoted_tweet.get('id_str')}"
        _enrich_quoted_post_and_actor(conn, quoted_tweet, case_id, raw_ref=raw_ref)
    elif tdict.get("quotedTweetId"):
        quoted_id = f"x:{tdict['quotedTweetId']}"

    reply_to = tdict.get("inReplyToTweetId") or tdict.get("in_reply_to_status_id_str")
    reply_to_id = f"x:{reply_to}" if reply_to else None

    metrics = _extract_twscrape_metrics(tdict)

    media_urls: List[str] = []
    media = tdict.get("media") or {}
    if isinstance(media, dict):
        for p in media.get("photos") or []:
            if isinstance(p, dict) and p.get("url"):
                media_urls.append(p["url"])

    media_local_path = None
    if download_media and media_urls:
        media_local_path = save_first_image(
            conn, post_id, media_urls, media_dir=media_dir, raw_dir=raw_dir
        )

    url = tdict.get("url") or f"https://x.com/{handle or 'i/web'}/status/{tid}"
    upsert_post(
        conn,
        {
            "post_id": post_id,
            "platform": "x",
            "case_id": case_id,
            "actor_id": actor_id,
            "url": url,
            "created_ms": created_ms,
            "created_iso": created_iso,
            "text": tdict.get("rawContent") or tdict.get("text") or "",
            "lang": tdict.get("lang"),
            "metrics_json": metrics,
            "quoted_id": quoted_id,
            "reply_to_id": reply_to_id,
            "conversation_id": str(tdict.get("conversationId") or tid),
            "outbound_urls_json": outbound_urls,
            "media_remote_json": media_urls,
            "media_local_path": media_local_path,
            "has_community_note": 0,
            "discovered_by": discovered_by,
            "raw_ref": raw_ref,
        },
    )
    return get_post(conn, post_id)


def _download_top_amplifier_media(
    conn: sqlite3.Connection,
    case_id: str,
    raw_dir: Optional[Path] = None,
    media_dir: Optional[Path] = None,
) -> Optional[str]:
    """Download image only for the single highest-likes amplifier (or hero fallback if needed)."""
    case = get_case(conn, case_id)
    if not case:
        return None
    posts = get_case_posts(conn, case_id)
    seed_id = f"x:{case['seed_tweet_id']}"
    seed_post = next((p for p in posts if p["post_id"] == seed_id), None)
    parent_id = seed_post.get("quoted_id") if seed_post else None

    x_candidates = [
        p for p in posts
        if p["platform"] == "x" and p["post_id"] not in (seed_id, parent_id)
    ]
    if not x_candidates:
        return None

    def _likes(p: Dict[str, Any]) -> int:
        return int(json.loads(p.get("metrics_json") or "{}").get("likes") or 0)

    by_likes = sorted(x_candidates, key=_likes, reverse=True)
    top_amp = by_likes[0]
    top_remote = json.loads(top_amp.get("media_remote_json") or "[]")
    if top_remote:
        if top_amp.get("media_local_path"):
            return top_amp["media_local_path"]
        local_path = save_first_image(
            conn, top_amp["post_id"], top_remote, media_dir=media_dir, raw_dir=raw_dir
        )
        if local_path:
            conn.execute(
                "UPDATE posts SET media_local_path = ? WHERE post_id = ?",
                (local_path, top_amp["post_id"]),
            )
            conn.commit()
            return local_path

    has_valid_web_img = any(
        p["platform"] == "web"
        and (p.get("text") or "").strip()
        and "deleted" not in (p.get("text") or "").splitlines()[0].lower()
        and p.get("media_local_path")
        for p in posts
    )
    seed_has_img = bool(seed_post and seed_post.get("media_local_path"))
    if not has_valid_web_img and not seed_has_img:
        for p in x_candidates:
            if p["post_id"] == top_amp["post_id"]:
                continue
            remote = json.loads(p.get("media_remote_json") or "[]")
            if not remote:
                continue
            if p.get("media_local_path"):
                return p["media_local_path"]
            local_path = save_first_image(
                conn, p["post_id"], remote, media_dir=media_dir, raw_dir=raw_dir
            )
            if local_path:
                conn.execute(
                    "UPDATE posts SET media_local_path = ? WHERE post_id = ?",
                    (local_path, p["post_id"]),
                )
                conn.commit()
                return local_path

    return None


def _count_used_x_requests(conn: sqlite3.Connection) -> int:
    cur = conn.execute(
        "SELECT COUNT(*) AS c FROM fetch_log WHERE kind IN ('twscrape_detail', 'twscrape_search')"
    )
    return int(cur.fetchone()["c"])


def _now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _is_block_or_rate_error(exc: Exception) -> bool:
    msg = str(exc).lower()
    return any(
        tok in msg
        for tok in ("429", "rate", "lock", "checkpoint", "suspend", "401", "403", "no active")
    )


async def _run_forward_async(
    conn: sqlite3.Connection,
    case_id: str,
    window_days_before: int,
    window_days_after: int,
    raw_dir: Optional[Path] = None,
    media_dir: Optional[Path] = None,
    download_media: bool = True,
) -> int:
    try:
        from twscrape import API  # type: ignore
    except ImportError as exc:
        raise RuntimeError(
            "twscrape is not installed (requires Python >= 3.10). "
            "Run step 5 on Python 3.10+ with twscrape and cookie-authenticated accounts.db."
        ) from exc

    cfg = load_config()
    accounts_db = resolve_path(cfg["paths"]["accounts_db"])
    if not accounts_db.exists():
        raise RuntimeError(f"Missing twscrape pool {accounts_db}. Add cookie-only accounts first.")

    if raw_dir is None:
        raw_dir = resolve_path(cfg["paths"]["raw_dir"])

    max_per_case = int(cfg["budgets"]["max_x_requests_per_case"])
    max_total = int(cfg["budgets"]["max_x_requests_total"])
    delay_min = max(5.0, float(cfg["delays"]["x_delay_min_sec"]))
    delay_max = max(10.0, float(cfg["delays"]["x_delay_max_sec"]))
    max_replies = min(25, int(cfg["budgets"]["max_replies"]))

    api = API(str(accounts_db))
    requests_this_run = 0

    def _check_budget() -> None:
        total_used = _count_used_x_requests(conn)
        if requests_this_run >= max_per_case or total_used >= max_total:
            raise StopCollection(
                f"X request budget reached (case_run={requests_this_run}/{max_per_case}, total={total_used}/{max_total})"
            )

    async def _human_pace() -> None:
        """Randomized human-like pacing + periodic longer cooldown every 10 requests."""
        if requests_this_run > 0:
            jitter = random.uniform(delay_min, delay_max)
            if requests_this_run % 10 == 0:
                jitter += random.uniform(15.0, 25.0)
            await asyncio.sleep(jitter)

    async def _cached_async_fetch(kind: str, key: str, coro_fn):
        nonlocal requests_this_run
        existing = get_fetch_log(conn, kind, key)
        if existing and existing["status"] in ("ok", "not_found"):
            raw_path_str = existing.get("raw_path")
            if raw_path_str and resolve_path(raw_path_str).exists():
                return existing["status"], json.loads(resolve_path(raw_path_str).read_text(encoding="utf-8")), raw_path_str
            return existing["status"], [], raw_path_str

        _check_budget()
        await _human_pace()
        requests_this_run += 1

        try:
            items = await coro_fn()
        except Exception as exc:
            if _is_block_or_rate_error(exc):
                log_fetch(conn, kind, key, "rate_limited", 429, None, _now_iso())
                raise StopCollection(f"Rate limited or account restricted on {kind}:{key}: {exc}") from exc
            log_fetch(conn, kind, key, "error", None, None, _now_iso())
            return "error", [], None

        target_dir = raw_dir / kind
        target_dir.mkdir(parents=True, exist_ok=True)
        raw_file = target_dir / f"{safe_filename(key)}.json"
        raw_file.write_text(json.dumps(items, ensure_ascii=False, indent=2), encoding="utf-8")
        try:
            raw_path_str = str(raw_file.relative_to(ROOT_DIR))
        except ValueError:
            raw_path_str = str(raw_file)

        log_fetch(conn, kind, key, "ok", 200, raw_path_str, _now_iso())
        return "ok", items, raw_path_str

    async def _search(query: str, limit: int, product: str, discovered_by: str) -> int:
        key = f"{product}:{query}"

        async def _do():
            out = []
            async for tw in api.search(query, limit=limit, kv={"product": product}):
                out.append(_twscrape_tweet_to_dict(tw))
            return out

        status, items, raw_path = await _cached_async_fetch("twscrape_search", key, _do)
        added = 0
        if status == "ok":
            for item in items:
                if store_twscrape_tweet(
                    conn, item, case_id, discovered_by, raw_ref=raw_path,
                    raw_dir=raw_dir, media_dir=media_dir, download_media=False
                ):
                    added += 1
        return added

    key_tweets = select_key_tweets(
        conn, case_id, max_key=int(cfg["budgets"]["max_key_tweets_per_case"])
    )

    # 1. Quote-tweets for each key tweet (skip Latest if Top already returned < 15 to save requests)
    for kt in key_tweets:
        tid = kt["post_id"].removeprefix("x:")
        n_top = await _search(f"quoted_tweet_id:{tid}", limit=20, product="Top", discovered_by="forward_quote")
        if n_top >= 15:
            await _search(f"quoted_tweet_id:{tid}", limit=20, product="Latest", discovered_by="forward_quote")

    # 2. Shares of up to 2 dated/valid source articles within case window
    case = get_case(conn, case_id)
    seed_post = get_post(conn, f"x:{case['seed_tweet_id']}") if case else None
    since_str = None
    until_str = None
    if seed_post and seed_post.get("created_ms"):
        seed_dt = datetime.fromtimestamp(seed_post["created_ms"] / 1000.0, tz=timezone.utc)
        since_str = (seed_dt - timedelta(days=window_days_before)).strftime("%Y-%m-%d")
        until_str = (seed_dt + timedelta(days=window_days_after)).strftime("%Y-%m-%d")

    valid_sources = [
        p for p in get_case_posts(conn, case_id)
        if p["platform"] == "web" and p.get("url") and (p.get("text") or "").strip()
    ]
    for p in valid_sources[:2]:
        parsed = urlparse(p["url"])
        frag = f"{parsed.netloc}{parsed.path}".strip("/")
        if not frag:
            continue
        q = f'url:"{frag}"'
        if since_str and until_str:
            q += f" since:{since_str} until:{until_str}"
        await _search(q, limit=20, product="Latest", discovered_by="forward_url")

    # 3. Replies (capped at max_replies for seed, 15 for other key tweets)
    seed_id = f"x:{case['seed_tweet_id']}" if case else ""
    for kt in key_tweets:
        tid = kt["post_id"].removeprefix("x:")
        reply_cap = max_replies if kt["post_id"] == seed_id else 15
        key = f"replies:{tid}"

        async def _do_replies(tweet_id_int: int = int(tid), lim: int = reply_cap):
            out = []
            async for tw in api.tweet_replies(tweet_id_int, limit=lim):
                out.append(_twscrape_tweet_to_dict(tw))
            return out

        status, items, raw_path = await _cached_async_fetch("twscrape_detail", key, _do_replies)
        if status == "ok":
            for item in items:
                store_twscrape_tweet(
                    conn, item, case_id, "forward_reply", raw_ref=raw_path,
                    raw_dir=raw_dir, media_dir=media_dir, download_media=False
                )

    if download_media:
        _download_top_amplifier_media(conn, case_id, raw_dir=raw_dir, media_dir=media_dir)

    update_case_status(conn, case_id, "forward_done")
    return requests_this_run


def run_forward(
    conn: sqlite3.Connection,
    case_id: str,
    window_days_before: int = 7,
    window_days_after: int = 14,
    raw_dir: Optional[Path] = None,
    media_dir: Optional[Path] = None,
    download_media: bool = True,
) -> int:
    """Run forward expansion on X for a case."""
    return asyncio.run(
        _run_forward_async(
            conn,
            case_id=case_id,
            window_days_before=window_days_before,
            window_days_after=window_days_after,
            raw_dir=raw_dir,
            media_dir=media_dir,
            download_media=download_media,
        )
    )
