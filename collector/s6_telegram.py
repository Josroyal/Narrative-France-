"""Step 6 (optional): Scrape public Telegram channels via t.me/s/<channel>."""

from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import re
import sqlite3
from typing import Any, Dict, List, Optional, Set

from bs4 import BeautifulSoup
import httpx

from collector import load_config
from collector.cache import cached_fetch
from collector.db import get_case, get_case_posts, get_post, upsert_actor, upsert_post
from collector.media import save_first_image
from collector.timeutil import normalize
from collector.urls import canonicalize, extract_urls

_BG_URL_RE = re.compile(r"url\(['\"]?(https?://[^'\"\)]+)['\"]?\)")


def _parse_views(text: str) -> int:
    s = (text or "").strip().upper()
    if not s:
        return 0
    try:
        if s.endswith("K"):
            return int(float(s[:-1]) * 1_000)
        if s.endswith("M"):
            return int(float(s[:-1]) * 1_000_000)
        return int(float(s))
    except ValueError:
        return 0


def parse_telegram_page(html: str, channel: str) -> List[Dict[str, Any]]:
    """Parse a t.me/s/<channel> HTML page into a list of message dicts."""
    soup = BeautifulSoup(html, "html.parser")
    results: List[Dict[str, Any]] = []

    for msg_el in soup.select(".tgme_widget_message"):
        data_post = msg_el.get("data-post")
        if not data_post or "/" not in data_post:
            continue
        msg_num = data_post.split("/")[-1]

        time_el = msg_el.select_one("a.tgme_widget_message_date time[datetime]")
        created_ms, created_iso = (None, None)
        if time_el and time_el.get("datetime"):
            try:
                created_ms, created_iso = normalize(time_el["datetime"])
            except ValueError:
                pass

        text_el = msg_el.select_one(".tgme_widget_message_text")
        text = text_el.get_text(" ", strip=True) if text_el else ""

        links: List[str] = []
        if text_el:
            for a in text_el.select("a[href]"):
                href = a["href"]
                if href.startswith("http"):
                    links.append(href)
        for u in extract_urls(text):
            if u not in links:
                links.append(u)

        fwd_el = msg_el.select_one(".tgme_widget_message_forwarded_from_name")
        forwarded_from = fwd_el.get_text(strip=True) if fwd_el else None

        views_el = msg_el.select_one(".tgme_widget_message_views")
        views = _parse_views(views_el.get_text(strip=True) if views_el else "")

        image_urls: List[str] = []
        photo_el = msg_el.select_one(".tgme_widget_message_photo_wrap")
        if photo_el and photo_el.get("style"):
            m = _BG_URL_RE.search(photo_el["style"])
            if m:
                image_urls.append(m.group(1))

        results.append(
            {
                "data_post": data_post,
                "msg_num": int(msg_num) if msg_num.isdigit() else 0,
                "created_ms": created_ms,
                "created_iso": created_iso,
                "text": text,
                "links": links,
                "forwarded_from": forwarded_from,
                "views": views,
                "image_urls": image_urls,
                "url": f"https://t.me/{data_post}",
            }
        )
    return results


def _source_phrases(conn: sqlite3.Connection, case_id: str) -> List[str]:
    """Extract 4-word distinctive phrases from collected source article titles."""
    phrases: List[str] = []
    for p in get_case_posts(conn, case_id):
        if p["platform"] != "web" or not p.get("text"):
            continue
        title = p["text"].splitlines()[0].strip()
        words = [w for w in re.split(r"\s+", title) if len(w) >= 3]
        if len(words) >= 4:
            phrases.append(" ".join(words[:4]).lower())
    return phrases


def run_telegram(
    conn: sqlite3.Connection,
    case_id: str,
    channels: List[str],
    window_days_before: int = 7,
    max_pages_per_channel: int = 10,
    queries: Optional[List[str]] = None,
    max_matches_per_channel: int = 4,
    raw_dir: Optional[Path] = None,
    media_dir: Optional[Path] = None,
    download_media: bool = True,
) -> int:
    """Scrape public Telegram channels via ?q= search and/or ?before= pagination."""
    if not channels:
        return 0

    case = get_case(conn, case_id)
    if not case:
        raise ValueError(f"Case {case_id!r} not found")

    seed_post = get_post(conn, f"x:{case['seed_tweet_id']}")
    seed_ms = int(seed_post["created_ms"]) if (seed_post and seed_post.get("created_ms")) else None
    window_start_ms = None
    if seed_ms:
        seed_dt = datetime.fromtimestamp(seed_ms / 1000.0, tz=timezone.utc)
        window_start_ms = int((seed_dt - timedelta(days=window_days_before)).timestamp() * 1000)

    source_urls: Set[str] = {
        p["url"] for p in get_case_posts(conn, case_id) if p["platform"] == "web" and p.get("url")
    }
    phrases = _source_phrases(conn, case_id)
    cfg = load_config()
    timeout = float(cfg["delays"]["http_timeout_sec"])

    saved = 0
    for channel in channels:
        channel = channel.lstrip("@").strip()
        if not channel:
            continue

        actor_id = f"tg:{channel}"
        upsert_actor(
            conn,
            {
                "actor_id": actor_id,
                "platform": "telegram",
                "handle": channel,
                "display_name": channel,
                "followers": None,
                "is_media_or_public": 1,
                "raw_ref": None,
            },
        )

        channel_saved = 0

        def _store_tg_msg(m: Dict[str, Any], raw_path: Optional[str]) -> bool:
            nonlocal saved, channel_saved
            if channel_saved >= max_matches_per_channel:
                return False
            canon_links = [
                canonicalize(u, conn=conn, unwrap=True, raw_dir=raw_dir)
                for u in m["links"]
            ]
            post_id = f"tg:{m['data_post']}"
            media_local = None
            if download_media and m["image_urls"]:
                media_local = save_first_image(
                    conn, post_id, m["image_urls"], media_dir=media_dir, raw_dir=raw_dir
                )
            upsert_post(
                conn,
                {
                    "post_id": post_id,
                    "platform": "telegram",
                    "case_id": case_id,
                    "actor_id": actor_id,
                    "url": m["url"],
                    "created_ms": m["created_ms"],
                    "created_iso": m["created_iso"],
                    "text": m["text"],
                    "lang": None,
                    "metrics_json": {
                        "likes": 0,
                        "retweets": 0,
                        "quotes": 0,
                        "replies": 0,
                        "views": m["views"],
                        "forwarded_from": m["forwarded_from"],
                    },
                    "outbound_urls_json": canon_links,
                    "media_remote_json": m["image_urls"],
                    "media_local_path": media_local,
                    "has_community_note": 0,
                    "discovered_by": "telegram",
                    "raw_ref": raw_path,
                },
            )
            saved += 1
            channel_saved += 1
            return True

        # Mode A: Targeted ?q= search on public Telegram channel (jumps directly to relevant posts)
        if queries:
            for q in queries:
                if channel_saved >= max_matches_per_channel:
                    break
                page_key = f"{channel}:q_{q}"
                url = f"https://t.me/s/{channel}?q={q}"

                def _fetch_q(target_url: str = url):
                    try:
                        with httpx.Client(follow_redirects=True, timeout=timeout) as client:
                            resp = client.get(target_url, headers={"User-Agent": "Mozilla/5.0"})
                            if resp.status_code == 429:
                                return "rate_limited", 429, None
                            if resp.status_code >= 400:
                                return "error", resp.status_code, resp.text
                            return "ok", resp.status_code, resp.text
                    except httpx.HTTPError as e:
                        return "error", None, str(e)

                status, html, raw_path = cached_fetch(
                    conn, "telegram", page_key, _fetch_q, ext="html", raw_dir=raw_dir
                )
                if status != "ok" or not html:
                    continue
                msgs = [
                    m for m in parse_telegram_page(html, channel)
                    if (m.get("text") or "").strip() and len((m.get("text") or "").strip()) > 30
                ]
                # Prefer messages published on or before the seed tweet (upstream context)
                if seed_ms:
                    upstream = [m for m in msgs if m["created_ms"] and m["created_ms"] <= seed_ms]
                    msgs = upstream if upstream else msgs
                # Take the most recent relevant messages
                for m in reversed(msgs[-2:]):
                    _store_tg_msg(m, raw_path)
            continue

        # Mode B: Standard ?before= pagination within case window
        before: Optional[int] = None
        for _ in range(max_pages_per_channel):
            page_key = f"{channel}:{before or 'latest'}"
            url = f"https://t.me/s/{channel}" + (f"?before={before}" if before else "")

            def _fetch(target_url: str = url):
                try:
                    with httpx.Client(follow_redirects=True, timeout=timeout) as client:
                        resp = client.get(target_url, headers={"User-Agent": "Mozilla/5.0"})
                        if resp.status_code == 429:
                            return "rate_limited", 429, None
                        if resp.status_code >= 400:
                            return "error", resp.status_code, resp.text
                        return "ok", resp.status_code, resp.text
                except httpx.HTTPError as e:
                    return "error", None, str(e)

            status, html, raw_path = cached_fetch(
                conn, "telegram", page_key, _fetch, ext="html", raw_dir=raw_dir
            )
            if status != "ok" or not html:
                break

            msgs = parse_telegram_page(html, channel)
            if not msgs:
                break

            oldest_before_window = False
            for m in msgs:
                if window_start_ms and m["created_ms"] and m["created_ms"] < window_start_ms:
                    oldest_before_window = True
                    continue

                canon_links = [
                    canonicalize(u, conn=conn, unwrap=True, raw_dir=raw_dir)
                    for u in m["links"]
                ]
                url_match = any(u in source_urls for u in canon_links)
                text_lower = (m["text"] or "").lower()
                phrase_match = any(ph in text_lower for ph in phrases)

                if not (url_match or phrase_match):
                    continue

                _store_tg_msg(m, raw_path)

            min_num = min((m["msg_num"] for m in msgs if m["msg_num"] > 0), default=0)
            if oldest_before_window or min_num <= 1 or min_num == before or channel_saved >= max_matches_per_channel:
                break
            before = min_num

    return saved
