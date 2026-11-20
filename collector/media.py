"""Download and resize the first image of a post/article at collection time (no duplicate .bin copies)."""

from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path
import re
import sqlite3
from typing import List, Optional

import httpx
from PIL import Image

from collector import ROOT_DIR, load_config, resolve_path
from collector.cache import StopCollection
from collector.db import get_fetch_log, log_fetch

_SAFE_POST_RE = re.compile(r"[^A-Za-z0-9._-]+")


def safe_post_id(post_id: str) -> str:
    """Convert post_id (e.g. 'x:123' or 'web:ab12') to a safe filename stem."""
    return _SAFE_POST_RE.sub("_", post_id).strip("_")


def compute_dhash(image_path: Path, hash_size: int = 8) -> Optional[int]:
    """Compute a 64-bit perceptual difference hash (dHash) using Pillow."""
    try:
        with Image.open(image_path) as img:
            gray = img.convert("L").resize((hash_size + 1, hash_size), Image.Resampling.LANCZOS)
            pixels = list(gray.getdata())
        bits = 0
        for row in range(hash_size):
            offset = row * (hash_size + 1)
            for col in range(hash_size):
                bits = (bits << 1) | (1 if pixels[offset + col] > pixels[offset + col + 1] else 0)
        return bits
    except Exception:
        return None


def hamming_distance(h1: int, h2: int) -> int:
    """Bitwise Hamming distance between two perceptual hashes."""
    return (h1 ^ h2).bit_count()


def _now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def save_first_image(
    conn: sqlite3.Connection,
    post_id: str,
    urls: List[str],
    media_dir: Optional[Path] = None,
    raw_dir: Optional[Path] = None,  # kept for backwards-compatible signature
    max_width: Optional[int] = None,
    quality: Optional[int] = None,
    timeout: float = 10.0,
) -> Optional[str]:
    """Download the first image in `urls`, resize to max 480px wide JPEG directly into data/media/.

    Logs fetch in fetch_log(kind='media') so URLs are never re-fetched, without writing duplicate .bin files.
    """
    del raw_dir
    if not urls:
        return None

    cfg = load_config()
    if media_dir is None:
        media_dir = resolve_path(cfg["paths"]["media_dir"])
    if max_width is None:
        max_width = int(cfg["export"]["image_max_width"])
    if quality is None:
        quality = int(cfg["export"]["image_quality"])

    media_dir.mkdir(parents=True, exist_ok=True)
    out_file = media_dir / f"{safe_post_id(post_id)}.jpg"

    def _rel_path(p: Path) -> str:
        try:
            return str(p.relative_to(ROOT_DIR))
        except ValueError:
            return str(p)

    if out_file.exists():
        return _rel_path(out_file)

    first_url = urls[0]
    if not first_url or not first_url.startswith(("http://", "https://")):
        return None

    existing = get_fetch_log(conn, "media", first_url)
    if existing and existing["status"] in ("ok", "not_found"):
        if existing["status"] == "ok" and existing.get("raw_path"):
            p = resolve_path(existing["raw_path"])
            if p.exists() and p.suffix.lower() == ".jpg":
                return existing["raw_path"]
        return None

    try:
        with httpx.Client(follow_redirects=True, timeout=timeout) as client:
            resp = client.get(first_url, headers={"User-Agent": "Mozilla/5.0"})
            if resp.status_code == 429:
                log_fetch(conn, "media", first_url, "rate_limited", 429, None, _now_iso())
                raise StopCollection(f"Rate limited fetching media {first_url}")
            if resp.status_code == 404:
                log_fetch(conn, "media", first_url, "not_found", 404, None, _now_iso())
                return None
            if resp.status_code >= 400:
                log_fetch(conn, "media", first_url, "error", resp.status_code, None, _now_iso())
                return None
            raw_bytes = resp.content
            http_status = resp.status_code
    except httpx.HTTPError:
        log_fetch(conn, "media", first_url, "error", None, None, _now_iso())
        return None

    try:
        with Image.open(BytesIO(raw_bytes)) as img:
            if img.mode in ("RGBA", "P", "LA"):
                bg = Image.new("RGB", img.size, (255, 255, 255))
                if img.mode == "P":
                    img = img.convert("RGBA")
                bg.paste(img, mask=img.split()[-1] if "A" in img.mode else None)
                img = bg
            elif img.mode != "RGB":
                img = img.convert("RGB")

            if img.width > max_width:
                ratio = max_width / float(img.width)
                new_height = max(1, int(round(img.height * ratio)))
                img = img.resize((max_width, new_height), Image.Resampling.LANCZOS)

            img.save(out_file, format="JPEG", quality=quality, optimize=True)
        rel = _rel_path(out_file)
        log_fetch(conn, "media", first_url, "ok", http_status, rel, _now_iso())
        return rel
    except Exception:
        log_fetch(conn, "media", first_url, "error", http_status, None, _now_iso())
        return None
