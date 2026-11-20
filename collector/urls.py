"""URL canonicalization, redirect unwrapping, and social URL detection."""

import hashlib
import json
from pathlib import Path
import re
import sqlite3
from typing import List, Optional
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

import httpx

from collector.cache import cached_fetch

SHORTENERS = {
    "t.co",
    "bit.ly",
    "ow.ly",
    "buff.ly",
    "tinyurl.com",
    "lnkd.in",
    "dlvr.it",
}

STRIP_PARAMS = {
    "fbclid",
    "gclid",
    "xtor",
    "s",
    "t",
    "ref",
    "at_medium",
    "at_campaign",
}

SOCIAL_HOSTS = {
    "x.com",
    "twitter.com",
    "t.co",
    "t.me",
    "telegram.me",
    "facebook.com",
    "fb.com",
    "instagram.com",
    "tiktok.com",
    "youtube.com",
    "youtu.be",
}

_X_STATUS_RE = re.compile(r"^/(?:[^/]+/status|i/web/status)/(\d+)")
_URL_RE = re.compile(r"https?://[^\s<>\"'\)\]]+")


def extract_urls(text: Optional[str]) -> List[str]:
    """Extract http(s) URLs from free text, stripping trailing punctuation."""
    if not text:
        return []
    urls = []
    for m in _URL_RE.findall(text):
        cleaned = m.rstrip(".,;:!?\"'")
        if cleaned:
            urls.append(cleaned)
    return urls


def unwrap_redirect(
    url: str,
    conn: Optional[sqlite3.Connection] = None,
    timeout: float = 10.0,
    raw_dir: Optional[Path] = None,
) -> str:
    """Follow redirects for known shortener domains, caching in fetch_log(kind='redirect')."""
    parsed = urlparse(url)
    host = (parsed.hostname or "").lower()
    if host not in SHORTENERS:
        return url

    def _fetch():
        try:
            with httpx.Client(follow_redirects=True, timeout=timeout) as client:
                resp = client.head(url, headers={"User-Agent": "Mozilla/5.0"})
                if resp.status_code in (405, 403, 400):
                    resp = client.get(url, headers={"User-Agent": "Mozilla/5.0"})
                final_url = str(resp.url)
                if resp.status_code == 429:
                    return "rate_limited", 429, None
                if resp.status_code >= 400:
                    return "error", resp.status_code, json.dumps({"url": url, "final_url": final_url})
                return "ok", resp.status_code, json.dumps({"url": url, "final_url": final_url})
        except httpx.HTTPError as e:
            return "error", None, json.dumps({"url": url, "error": str(e)})

    if conn is not None:
        status, content, _ = cached_fetch(
            conn, "redirect", url, _fetch, ext="json", raw_dir=raw_dir
        )
        if status == "ok" and content:
            try:
                data = json.loads(content)
                return data.get("final_url") or url
            except json.JSONDecodeError:
                return url
        return url

    status, _, payload = _fetch()
    if status == "ok" and payload:
        try:
            return json.loads(payload).get("final_url") or url
        except json.JSONDecodeError:
            return url
    return url


def canonicalize(
    url: str,
    conn: Optional[sqlite3.Connection] = None,
    unwrap: bool = True,
    timeout: float = 10.0,
    raw_dir: Optional[Path] = None,
) -> str:
    """Canonicalize a URL per spec §5.3.

    - Unwraps known shorteners (cached in fetch_log kind='redirect') when unwrap=True.
    - Lower-cases scheme and host, strips www./m./amp. subdomains.
    - Removes utm_* and tracking query params, fragment, trailing /amp and trailing /.
    - Returns 'x:<id>' for x.com/twitter.com status URLs.
    """
    if not url:
        return ""
    u = url.strip()
    if u.startswith("x:"):
        return u

    if unwrap:
        u = unwrap_redirect(u, conn=conn, timeout=timeout, raw_dir=raw_dir)

    try:
        parsed = urlparse(u)
        host = (parsed.hostname or "").lower()
    except ValueError:
        return u
    scheme = (parsed.scheme or "https").lower()

    for prefix in ("www.", "m.", "amp."):
        if host.startswith(prefix):
            host = host[len(prefix):]

    port = f":{parsed.port}" if parsed.port and parsed.port not in (80, 443) else ""
    netloc = f"{host}{port}"

    path = (parsed.path or "").rstrip("/")
    if host in ("x.com", "twitter.com"):
        m = _X_STATUS_RE.match(path)
        if m:
            return f"x:{m.group(1)}"

    if path.endswith("/amp"):
        path = path[:-4].rstrip("/")

    kept_params = [
        (k, v)
        for k, v in parse_qsl(parsed.query, keep_blank_values=True)
        if not k.lower().startswith("utm_") and k.lower() not in STRIP_PARAMS
    ]
    query = urlencode(kept_params, doseq=True)

    return urlunparse((scheme, netloc, path, "", query, ""))


def is_social_url(canonical_url: str) -> bool:
    """Return True if a canonical URL (or x:<id>) belongs to a social platform."""
    if not canonical_url:
        return False
    if canonical_url.startswith(("x:", "tg:")):
        return True
    try:
        host = (urlparse(canonical_url).hostname or "").lower()
    except ValueError:
        return False
    for prefix in ("www.", "m.", "amp."):
        if host.startswith(prefix):
            host = host[len(prefix):]
    return host in SOCIAL_HOSTS


def web_post_id(canonical_url: str) -> str:
    """Deterministic post_id for a web article: web:<sha1(canonical_url)[:16]>."""
    digest = hashlib.sha1(canonical_url.encode("utf-8")).hexdigest()[:16]
    return f"web:{digest}"
