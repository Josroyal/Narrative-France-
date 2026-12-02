"""Step 4: Fetch and parse cited/linked source articles via trafilatura."""

import json
from pathlib import Path
import sqlite3
from typing import Any, Dict, List, Optional, Set, Tuple
from urllib.parse import urlparse

from bs4 import BeautifulSoup
import httpx
import trafilatura

try:
    import truststore
    truststore.inject_into_ssl()
except ImportError:
    pass

from collector import load_config
from collector.cache import cached_fetch
from collector.db import get_case, get_case_posts, get_post, upsert_actor, upsert_edge, upsert_post
from collector.media import save_first_image
from collector.timeutil import normalize
from collector.urls import canonicalize, is_social_url, web_post_id


def _extract_og_image(html: str) -> Optional[str]:
    soup = BeautifulSoup(html, "html.parser")
    for prop in ("og:image", "twitter:image"):
        tag = soup.find("meta", attrs={"property": prop}) or soup.find("meta", attrs={"name": prop})
        if tag and tag.get("content"):
            return tag["content"].strip()
    return None


def parse_article_html(html: str, url: str) -> Dict[str, Any]:
    """Extract title, date, sitename, lead text, and og:image from HTML."""
    empty = {"title": "", "text": "", "sitename": None, "created_ms": None, "created_iso": None, "image_url": None}
    if html.lstrip().startswith("%PDF"):
        # a PDF, not a page: name it from its file instead of showing raw bytes
        stem = Path(urlparse(url).path).stem.replace("_", " ").replace("-", " ").strip()
        title = f"PDF document: {stem}" if stem else "PDF document"
        return {**empty, "title": title, "text": title}
    if "requires js enabled" in html.lower():
        return empty  # a JavaScript wall, not the article

    meta = trafilatura.extract_metadata(html, default_url=url)
    body = trafilatura.extract(html, include_comments=False, include_tables=False) or ""

    title = getattr(meta, "title", None) or ""
    date_str = getattr(meta, "date", None)
    sitename = getattr(meta, "sitename", None)
    description = getattr(meta, "description", None) or ""
    image_url = getattr(meta, "image", None) or _extract_og_image(html)

    lead = body.strip() or description.strip()
    if len(lead) > 300:
        lead = lead[:300].rstrip() + "…"

    text = f"{title}\n\n{lead}".strip() if title else lead

    created_ms, created_iso = (None, None)
    if date_str:
        try:
            created_ms, created_iso = normalize(date_str)
        except ValueError:
            created_ms, created_iso = (None, None)

    return {
        "title": title,
        "text": text,
        "sitename": sitename,
        "created_ms": created_ms,
        "created_iso": created_iso,
        "image_url": image_url,
    }


def fetch_and_store_article(
    conn: sqlite3.Connection,
    canonical_url: str,
    case_id: str,
    fetch_url: Optional[str] = None,
    raw_dir: Optional[Path] = None,
    media_dir: Optional[Path] = None,
    download_media: bool = True,
) -> Optional[Dict[str, Any]]:
    """Fetch HTML once, parse with trafilatura, store web: post and web: actor."""
    cfg = load_config()
    timeout = float(cfg["delays"]["http_timeout_sec"])
    target_url = fetch_url or canonical_url

    def _fetch():
        try:
            with httpx.Client(follow_redirects=True, timeout=timeout) as client:
                resp = client.get(target_url, headers={"User-Agent": "Mozilla/5.0"})
                if resp.status_code == 429:
                    return "rate_limited", 429, None
                if resp.status_code in (404, 410):
                    return "not_found", resp.status_code, None
                if resp.status_code >= 400:
                    return "error", resp.status_code, resp.text
                return "ok", resp.status_code, resp.text
        except httpx.HTTPError as e:
            return "error", None, str(e)

    status, html, raw_path = cached_fetch(
        conn, "article", canonical_url, _fetch, ext="html", raw_dir=raw_dir
    )

    domain = (urlparse(canonical_url).hostname or "unknown").lower()
    for prefix in ("www.", "m.", "amp."):
        if domain.startswith(prefix):
            domain = domain[len(prefix):]

    actor_id = f"web:{domain}"
    post_id = web_post_id(canonical_url)

    if status != "ok" or not html:
        upsert_actor(
            conn,
            {
                "actor_id": actor_id,
                "platform": "web",
                "handle": domain,
                "display_name": domain,
                "followers": None,
                "is_media_or_public": 1,
                "raw_ref": raw_path,
            },
        )
        upsert_post(
            conn,
            {
                "post_id": post_id,
                "platform": "web",
                "case_id": case_id,
                "actor_id": actor_id,
                "url": target_url,
                "created_ms": None,
                "created_iso": None,
                "text": "",
                "metrics_json": {"status": status},
                "discovered_by": "source",
                "raw_ref": raw_path,
            },
        )
        return get_post(conn, post_id)

    parsed = parse_article_html(html, target_url)
    upsert_actor(
        conn,
        {
            "actor_id": actor_id,
            "platform": "web",
            "handle": domain,
            "display_name": parsed["sitename"] or domain,
            "followers": None,
            "is_media_or_public": 1,
            "raw_ref": raw_path,
        },
    )

    media_urls = [parsed["image_url"]] if parsed["image_url"] else []
    media_local_path = None
    if download_media and media_urls:
        media_local_path = save_first_image(
            conn, post_id, media_urls, media_dir=media_dir, raw_dir=raw_dir
        )

    upsert_post(
        conn,
        {
            "post_id": post_id,
            "platform": "web",
            "case_id": case_id,
            "actor_id": actor_id,
            "url": target_url,
            "created_ms": parsed["created_ms"],
            "created_iso": parsed["created_iso"],
            "text": parsed["text"],
            "lang": None,
            "metrics_json": {"likes": 0, "retweets": 0, "quotes": 0, "replies": 0, "views": 0},
            "outbound_urls_json": [],
            "media_remote_json": media_urls,
            "media_local_path": media_local_path,
            "has_community_note": 0,
            "discovered_by": "source",
            "raw_ref": raw_path,
        },
    )
    return get_post(conn, post_id)


def run_sources(
    conn: sqlite3.Connection,
    case_id: str,
    raw_dir: Optional[Path] = None,
    media_dir: Optional[Path] = None,
    download_media: bool = True,
    max_source_images: int = 4,
) -> int:
    """Collect all cited/linked non-social source articles for a case."""
    case = get_case(conn, case_id)
    if not case:
        raise ValueError(f"Case {case_id!r} not found")

    note_urls_raw = json.loads(case.get("note_urls_json") or "[]")
    note_urls: List[str] = []
    fetch_url_by_canon: Dict[str, str] = {}
    for u in note_urls_raw:
        cu = canonicalize(u, conn=conn, unwrap=True, raw_dir=raw_dir)
        if cu and not is_social_url(cu):
            fetch_url_by_canon.setdefault(cu, u)
            if cu not in note_urls:
                note_urls.append(cu)

    posts = get_case_posts(conn, case_id)
    post_url_pairs: List[Tuple[str, str]] = []
    spine_post_urls: List[str] = []
    other_post_urls: List[str] = []
    all_urls: Set[str] = set(note_urls)

    for p in posts:
        if p["platform"] == "web":
            continue
        is_spine = p.get("discovered_by") in ("seed", "backward")
        outbound = json.loads(p.get("outbound_urls_json") or "[]")
        for u in outbound:
            cu = canonicalize(u, conn=conn, unwrap=True, raw_dir=raw_dir)
            if cu and not is_social_url(cu):
                fetch_url_by_canon.setdefault(cu, u)
                all_urls.add(cu)
                post_url_pairs.append((p["post_id"], cu))
                target_list = spine_post_urls if is_spine else other_post_urls
                if cu not in target_list:
                    target_list.append(cu)

    # Fetch spine-cited sources first, then Community Note sources, then remaining forward-cited sources,
    # capping downloaded og:image thumbnails at max_source_images valid articles.
    ordered_urls: List[str] = []
    seen_order: Set[str] = set()
    for cu in spine_post_urls + note_urls + other_post_urls:
        if cu not in seen_order:
            seen_order.add(cu)
            ordered_urls.append(cu)

    saved_images = 0
    for cu in ordered_urls:
        art = fetch_and_store_article(
            conn,
            cu,
            case_id=case_id,
            fetch_url=fetch_url_by_canon.get(cu),
            raw_dir=raw_dir,
            media_dir=media_dir,
            download_media=(download_media and saved_images < max_source_images),
        )
        if art and (art.get("text") or "").strip() and art.get("media_local_path"):
            saved_images += 1

    # Create NOTE_CITES edges (article -> seed tweet)
    seed_post_id = f"x:{case['seed_tweet_id']}"
    seed_post = get_post(conn, seed_post_id)
    for cu in note_urls:
        art_id = web_post_id(cu)
        art_post = get_post(conn, art_id)
        delta_t = None
        if seed_post and art_post and seed_post.get("created_ms") is not None and art_post.get("created_ms") is not None:
            delta_t = int(seed_post["created_ms"]) - int(art_post["created_ms"])
        upsert_edge(
            conn,
            {
                "edge_id": f"NOTE_CITES:{art_id}->{seed_post_id}",
                "case_id": case_id,
                "source_id": art_id,
                "target_id": seed_post_id,
                "edge_type": "NOTE_CITES",
                "delta_t_ms": delta_t,
                "confidence": 1.0,
                "evidence": case.get("note_text") or "Community Note citation",
            },
        )

    # Create CITES_SOURCE edges (article -> tweet/tg post)
    for post_id, cu in post_url_pairs:
        art_id = web_post_id(cu)
        art_post = get_post(conn, art_id)
        target_post = get_post(conn, post_id)
        delta_t = None
        if target_post and art_post and target_post.get("created_ms") is not None and art_post.get("created_ms") is not None:
            delta_t = int(target_post["created_ms"]) - int(art_post["created_ms"])
        upsert_edge(
            conn,
            {
                "edge_id": f"CITES_SOURCE:{art_id}->{post_id}",
                "case_id": case_id,
                "source_id": art_id,
                "target_id": post_id,
                "edge_type": "CITES_SOURCE",
                "delta_t_ms": delta_t,
                "confidence": 1.0,
                "evidence": f"outbound url match: {cu}",
            },
        )

    return len(all_urls)
