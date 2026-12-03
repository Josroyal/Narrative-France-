"""Step 2: Hydrate single tweets via X syndication endpoint (with optional twscrape fallback)."""

import json
import math
from pathlib import Path
import re
import sqlite3
from typing import Any, Dict, List, Optional, Tuple

import httpx

from collector import load_config
from collector.cache import cached_fetch
from collector.db import get_post, upsert_actor, upsert_post
from collector.media import save_first_image
from collector.timeutil import normalize
from collector.urls import canonicalize

SYNDICATION_URL = "https://cdn.syndication.twimg.com/tweet-result"
EXPECTED_SYNDICATION_FIELDS = (
    "in_reply_to_status_id_str",
    "quoted_tweet",
    "retweet_count",
    "quote_count",
    "views",
)
_MEDIA_STATUS_RE = re.compile(r"https?://(?:x|twitter)\.com/[^/]+/status/(\d+)")


def _extract_embedded_media_tweet_id(data: Dict[str, Any], tweet_id: str) -> Optional[str]:
    """Return source tweet ID when a tweet embeds another tweet's video/media without quoted_tweet."""
    own_id = str(tweet_id)
    candidates = list(data.get("mediaDetails") or []) + list((data.get("entities") or {}).get("media") or [])
    for item in candidates:
        if not isinstance(item, dict):
            continue
        expanded = item.get("expanded_url") or ""
        m = _MEDIA_STATUS_RE.search(expanded)
        if m and m.group(1) != own_id:
            return m.group(1)
    return None


def compute_syndication_token(tweet_id: str) -> str:
    """Port of react-tweet token: ((Number(id)/1e15)*Math.PI).toString(36).replace(/(0+|\\.)/g,'')."""
    val = (float(tweet_id) / 1e15) * math.pi
    int_part = int(val)
    frac_part = val - int_part

    alphabet = "0123456789abcdefghijklmnopqrstuvwxyz"

    def _to_base36(n: int) -> str:
        if n == 0:
            return "0"
        digits = []
        while n > 0:
            digits.append(alphabet[n % 36])
            n //= 36
        return "".join(reversed(digits))

    s = _to_base36(int_part)
    if frac_part > 0:
        frac_digits = []
        f = frac_part
        for _ in range(12):
            f *= 36
            d = int(f)
            frac_digits.append(alphabet[d])
            f -= d
            if f < 1e-12:
                break
        s += "." + "".join(frac_digits)
    cleaned = re.sub(r"(0+|\.)", "", s)
    return cleaned or "42"


def _expand_text(text: str, entities: Dict[str, Any]) -> str:
    for u in entities.get("urls") or []:
        short = u.get("url")
        expanded = u.get("expanded_url")
        if short and expanded:
            text = text.replace(short, expanded)
    return text


def _extract_media_urls(data: Dict[str, Any]) -> List[str]:
    urls: List[str] = []
    for p in data.get("photos") or []:
        if p.get("url"):
            urls.append(p["url"])
    for m in data.get("mediaDetails") or []:
        if m.get("media_url_https"):
            urls.append(m["media_url_https"])
        elif m.get("media_url"):
            urls.append(m["media_url"])
    # Deduplicate preserving order
    seen = set()
    out = []
    for u in urls:
        if u not in seen:
            seen.add(u)
            out.append(u)
    return out


def parse_syndication_payload(
    conn: sqlite3.Connection,
    tweet_id: str,
    data: Dict[str, Any],
    case_id: str,
    discovered_by: str,
    has_community_note: int = 0,
    discovery_order: Optional[int] = None,
    raw_ref: Optional[str] = None,
    media_dir: Optional[Path] = None,
    raw_dir: Optional[Path] = None,
    download_media: bool = True,
) -> Tuple[Optional[Dict[str, Any]], List[str]]:
    """Parse a syndication JSON dict into posts and actors tables.

    Returns (post_row, missing_fields).
    """
    missing_fields = [f for f in EXPECTED_SYNDICATION_FIELDS if f not in data]

    post_id = f"x:{tweet_id}"
    user = data.get("user") or {}
    user_id = str(user.get("id_str") or user.get("id") or user.get("screen_name") or "unknown")
    actor_id = f"x:{user_id}"

    cfg = load_config()
    threshold = int(cfg["export"]["private_account_follower_threshold"])
    followers = user.get("followers_count")
    if followers is None:
        missing_fields.append("user.followers_count")
    is_public = 1 if ((followers is not None and int(followers) >= threshold) or user.get("verified") or user.get("is_blue_verified")) else 0

    upsert_actor(
        conn,
        {
            "actor_id": actor_id,
            "platform": "x",
            "handle": user.get("screen_name"),
            "display_name": user.get("name"),
            "followers": int(followers) if followers is not None else None,
            "is_media_or_public": is_public,
            "raw_ref": raw_ref,
        },
    )

    created_ms, created_iso = (None, None)
    if data.get("created_at"):
        created_ms, created_iso = normalize(data["created_at"])

    entities = data.get("entities") or {}
    raw_text = data.get("text") or ""
    expanded_text = _expand_text(raw_text, entities)

    outbound_urls: List[str] = []
    for u in entities.get("urls") or []:
        target = u.get("expanded_url") or u.get("url")
        if target:
            canon = canonicalize(target, conn=conn, unwrap=True, raw_dir=raw_dir)
            if canon and canon not in outbound_urls:
                outbound_urls.append(canon)

    quoted = data.get("quoted_tweet") or {}
    quoted_id = f"x:{quoted['id_str']}" if quoted.get("id_str") else None
    if quoted_id is None:
        media_src_tid = _extract_embedded_media_tweet_id(data, tweet_id)
        if media_src_tid:
            quoted_id = f"x:{media_src_tid}"

    reply_to_raw = data.get("in_reply_to_status_id_str")
    reply_to_id = f"x:{reply_to_raw}" if reply_to_raw else None

    metrics = {
        "likes": int(data.get("favorite_count") or 0),
        "retweets": int(data.get("retweet_count") or 0),
        "quotes": int(data.get("quote_count") or 0),
        "replies": int(data.get("conversation_count") or 0),
        "views": int(data.get("views") or 0),
    }

    media_urls = _extract_media_urls(data)
    media_local_path = None
    if download_media and media_urls:
        media_local_path = save_first_image(
            conn, post_id, media_urls, media_dir=media_dir, raw_dir=raw_dir
        )

    handle = user.get("screen_name") or "i/web"
    post_url = f"https://x.com/{handle}/status/{tweet_id}"

    post_row = {
        "post_id": post_id,
        "platform": "x",
        "case_id": case_id,
        "actor_id": actor_id,
        "url": post_url,
        "created_ms": created_ms,
        "created_iso": created_iso,
        "text": expanded_text,
        "lang": data.get("lang"),
        "metrics_json": metrics,
        "quoted_id": quoted_id,
        "reply_to_id": reply_to_id,
        "conversation_id": str(data.get("conversation_id_str") or tweet_id),
        "outbound_urls_json": outbound_urls,
        "media_remote_json": media_urls,
        "media_local_path": media_local_path,
        "has_community_note": has_community_note,
        "discovered_by": discovered_by,
        "discovery_order": discovery_order,
        "raw_ref": raw_ref,
    }
    upsert_post(conn, post_row)
    return get_post(conn, post_id), missing_fields


def hydrate_tweet(
    conn: sqlite3.Connection,
    tweet_id: str,
    case_id: str,
    discovered_by: str = "seed",
    has_community_note: int = 0,
    discovery_order: Optional[int] = None,
    raw_dir: Optional[Path] = None,
    media_dir: Optional[Path] = None,
    download_media: bool = True,
) -> Tuple[Optional[Dict[str, Any]], List[str]]:
    """Hydrate a single tweet via syndication endpoint (cached on disk)."""
    tweet_id = str(tweet_id).removeprefix("x:")
    token = compute_syndication_token(tweet_id)
    cfg = load_config()
    timeout = float(cfg["delays"]["http_timeout_sec"])

    def _fetch():
        try:
            with httpx.Client(follow_redirects=True, timeout=timeout) as client:
                resp = client.get(
                    SYNDICATION_URL,
                    params={"id": tweet_id, "lang": "en", "token": token},
                    headers={"User-Agent": "Mozilla/5.0"},
                )
                if resp.status_code == 429:
                    return "rate_limited", 429, None
                if resp.status_code in (404, 410):
                    return "not_found", resp.status_code, None
                if resp.status_code >= 400:
                    return "error", resp.status_code, resp.text
                data = resp.json()
                if not data or data.get("__typename") == "TweetTombstone":
                    return "not_found", resp.status_code, data
                return "ok", resp.status_code, data
        except httpx.HTTPError as e:
            return "error", None, json.dumps({"error": str(e)})

    status, raw_content, raw_path = cached_fetch(
        conn, "syndication", tweet_id, _fetch, ext="json", raw_dir=raw_dir
    )

    if status == "ok" and raw_content:
        data = json.loads(raw_content)
        return parse_syndication_payload(
            conn=conn,
            tweet_id=tweet_id,
            data=data,
            case_id=case_id,
            discovered_by=discovered_by,
            has_community_note=has_community_note,
            discovery_order=discovery_order,
            raw_ref=raw_path,
            media_dir=media_dir,
            raw_dir=raw_dir,
            download_media=download_media,
        )

    # Record missing placeholder so gaps are visible
    post_id = f"x:{tweet_id}"
    upsert_post(
        conn,
        {
            "post_id": post_id,
            "platform": "x",
            "case_id": case_id,
            "actor_id": None,
            "url": f"https://x.com/i/web/status/{tweet_id}",
            "created_ms": None,
            "created_iso": None,
            "text": "",
            "lang": None,
            "metrics_json": {"status": "missing"},
            "discovered_by": discovered_by,
            "discovery_order": discovery_order,
            "raw_ref": raw_path,
        },
    )
    return get_post(conn, post_id), list(EXPECTED_SYNDICATION_FIELDS)
