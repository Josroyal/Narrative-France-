"""Disk-first caching for all network fetches (collect once, re-parse from disk)."""

from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import sqlite3
from typing import Any, Callable, Optional, Tuple, Union

from collector import load_config, resolve_path
from collector.db import get_fetch_log, log_fetch


class StopCollection(Exception):
    """Raised on HTTP 429, account lock, or budget exhaustion to stop cleanly."""


_SAFE_RE = re.compile(r"[^A-Za-z0-9._-]+")


def safe_filename(key: str, max_len: int = 80) -> str:
    """Convert an arbitrary key into a filesystem-safe deterministic filename."""
    cleaned = _SAFE_RE.sub("_", key).strip("_")
    digest = hashlib.sha1(key.encode("utf-8")).hexdigest()[:12]
    if not cleaned:
        return digest
    if len(cleaned) > max_len or cleaned != key:
        return f"{cleaned[:max_len]}_{digest}"
    return cleaned


def _now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def cached_fetch(
    conn: sqlite3.Connection,
    kind: str,
    key: str,
    fetch_fn: Callable[[], Tuple[str, Optional[int], Union[str, bytes, dict, list, None]]],
    ext: str = "json",
    account: Optional[str] = None,
    raw_dir: Optional[Path] = None,
    binary: bool = False,
) -> Tuple[str, Union[str, bytes, None], Optional[str]]:
    """Fetch once and cache raw response on disk before any parsing.

    Returns (status, raw_content, raw_path_str).
    - If fetch_log has (kind, key) with status 'ok' or 'not_found', reads from disk.
    - On HTTP 429 or status 'rate_limited', logs 'rate_limited' and raises StopCollection.
    """
    existing = get_fetch_log(conn, kind, key)
    if existing and existing["status"] in ("ok", "not_found"):
        raw_path_str = existing.get("raw_path")
        if raw_path_str:
            p = resolve_path(raw_path_str)
            if p.exists():
                content = p.read_bytes() if binary else p.read_text(encoding="utf-8", errors="replace")
                return existing["status"], content, raw_path_str
        if existing["status"] == "not_found":
            return "not_found", None, raw_path_str

    if raw_dir is None:
        cfg = load_config()
        raw_dir = resolve_path(cfg["paths"]["raw_dir"])

    status, http_status, payload = fetch_fn()

    if http_status == 429 or status == "rate_limited":
        log_fetch(conn, kind, key, "rate_limited", http_status or 429, None, _now_iso(), account=account)
        raise StopCollection(f"Rate limited or locked on {kind}:{key} (http={http_status})")

    target_dir = raw_dir / kind
    target_dir.mkdir(parents=True, exist_ok=True)
    fname = f"{safe_filename(key)}.{ext.lstrip('.')}"
    raw_file = target_dir / fname

    # Store relative to repo root when inside it, else absolute
    try:
        from collector import ROOT_DIR
        raw_path_str = str(raw_file.relative_to(ROOT_DIR))
    except ValueError:
        raw_path_str = str(raw_file)

    raw_content: Union[str, bytes, None]
    if payload is None:
        raw_content = None
        if status == "not_found":
            raw_file.write_text("", encoding="utf-8")
        else:
            raw_path_str = None
    elif isinstance(payload, bytes):
        raw_file.write_bytes(payload)
        raw_content = payload if binary else payload.decode("utf-8", errors="replace")
    elif isinstance(payload, (dict, list)):
        text = json.dumps(payload, ensure_ascii=False, indent=2)
        raw_file.write_text(text, encoding="utf-8")
        raw_content = text
    else:
        text = str(payload)
        raw_file.write_text(text, encoding="utf-8")
        raw_content = text

    log_fetch(conn, kind, key, status, http_status, raw_path_str, _now_iso(), account=account)
    return status, raw_content, raw_path_str
