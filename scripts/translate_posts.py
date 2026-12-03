#!/usr/bin/env python3
"""Pre-translate every post, story title and Community Note into English and French with DeepL.

Reads the viewer's exported data (viewer/public/exports/*.graph.json and viewer/public/ai/ai_atlas.json),
collects each distinct text, and writes viewer/public/i18n/posts.json:

    { "<original text, whitespace collapsed>": { "src": "fr", "en": "...", "fr": "..." }, ... }

The viewer looks texts up by that key (see viewer/src/i18n/i18n.tsx), so the original always stays
available for "See original". Texts already in the file are not sent again, so re-running after new
posts are collected only translates what is new.

Usage (the key is read from Narrative-France-/.env as DEEPL_API_KEY=..., never passed on the command line):
    python scripts/translate_posts.py --dry-run     # count characters, send nothing
    python scripts/translate_posts.py               # translate and write the file

DeepL API Free allows about 500,000 characters a month. Post text is sent to DeepL's servers.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "viewer" / "public"
OUT = PUBLIC / "i18n" / "posts.json"
BATCH = 40  # texts per request (DeepL allows 50)


def key_of(text: str) -> str:
    """Must match postKey() in viewer/src/i18n/i18n.tsx."""
    return re.sub(r"\s+", " ", text).strip()


def collect() -> list[str]:
    texts: set[str] = set()

    def add(t):
        if isinstance(t, str):
            k = key_of(t)
            # skip empties, bare links and handles: nothing to translate
            if len(k) >= 3 and not re.fullmatch(r"(https?://\S+|@\w+|[\W\d_]+)", k):
                texts.add(k)

    for f in sorted((PUBLIC / "exports").glob("*.graph.json")):
        g = json.loads(f.read_text(encoding="utf-8"))
        add(g.get("case", {}).get("title"))
        for n in g.get("nodes", []):
            add(n.get("text"))
            add(n.get("title"))
    atlas = PUBLIC / "ai" / "ai_atlas.json"
    if atlas.exists():
        a = json.loads(atlas.read_text(encoding="utf-8"))
        for c in a.get("cases", []):
            add(c.get("title"))
            add(c.get("noteText"))
        for p in a.get("posts", []):
            add(p.get("text"))
    return sorted(texts)


def load_env_key() -> str:
    env = ROOT / ".env"
    if env.exists():
        for line in env.read_text(encoding="utf-8").splitlines():
            if line.strip().startswith("DEEPL_API_KEY="):
                return line.split("=", 1)[1].strip().strip('"').strip("'")
    return os.environ.get("DEEPL_API_KEY", "")


def deepl(key: str, texts: list[str], target: str) -> list[tuple[str, str]]:
    """Returns (detected source language, translation) for each text."""
    host = "api-free.deepl.com" if key.endswith(":fx") else "api.deepl.com"
    body = urllib.parse.urlencode([("target_lang", target)] + [("text", t) for t in texts]).encode()
    req = urllib.request.Request(
        f"https://{host}/v2/translate",
        data=body,
        headers={"Authorization": f"DeepL-Auth-Key {key}", "Content-Type": "application/x-www-form-urlencoded"},
    )
    for attempt in range(5):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                out = json.loads(r.read().decode("utf-8"))["translations"]
                return [(o["detected_source_language"].lower(), o["text"]) for o in out]
        except urllib.error.HTTPError as e:
            if e.code in (429, 503) and attempt < 4:  # too many requests: wait and retry
                time.sleep(2 ** attempt)
                continue
            if e.code == 456:
                sys.exit("DeepL quota for this month is used up (HTTP 456). Translations so far are saved.")
            if e.code == 403:
                sys.exit("DeepL refused the key (HTTP 403). Check DEEPL_API_KEY in .env.")
            raise
    raise RuntimeError("DeepL kept refusing requests")


def save(done: dict) -> None:
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(done, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


# languages the viewer can name and flag; anything else on a short text is a misdetection
KNOWN = {"fr", "en", "ru", "uk", "de", "es", "it", "ar", "pt", "sv", "ro", "pl"}
SHORT = 25


def _norm(t: str) -> str:
    return " ".join(t.split()).casefold()


def clean(done: dict) -> int:
    """Mark texts that need no translation with src "" (the viewer then shows them as they are):
    handles and links DeepL returns unchanged, and short texts it guesses as an odd language
    ("Merci !", "+3 replies", "Aller.")."""
    n = 0
    for text, e in done.items():
        if not e["src"]:
            continue
        unchanged = _norm(e["en"]) == _norm(text) and _norm(e["fr"] or text) == _norm(text)
        guessed = e["src"] not in {"fr", "en", "ru"} and len(text) < SHORT
        if unchanged or guessed or e["src"] not in KNOWN:
            e.update(src="", en=text, fr=text)
            n += 1
    return n


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dry-run", action="store_true", help="count what would be sent; send nothing")
    args = ap.parse_args()

    done: dict = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {}
    todo = [t for t in collect() if t not in done]
    chars = sum(len(t) for t in todo)
    print(f"{len(done)} texts already translated, {len(todo)} to do ({chars:,} characters; English pass)")
    if args.dry_run:
        return
    if not todo:
        if cleaned := clean(done):
            save(done)
            print(f"Marked {cleaned} texts as needing no translation")
        return
    key = load_env_key()
    if not key:
        sys.exit("No DEEPL_API_KEY found in Narrative-France-/.env")

    # 1) everything to English: DeepL also tells us each text's language
    for i in range(0, len(todo), BATCH):
        chunk = todo[i : i + BATCH]
        for text, (src, en) in zip(chunk, deepl(key, chunk, "EN-GB")):
            done[text] = {"src": src, "en": text if src == "en" else en, "fr": text if src == "fr" else ""}
        save(done)
        print(f"  English: {min(i + BATCH, len(todo))}/{len(todo)}")

    # 2) what is not French yet, to French
    need_fr = [t for t, e in done.items() if not e["fr"]]
    print(f"French pass: {len(need_fr)} texts ({sum(len(t) for t in need_fr):,} characters)")
    for i in range(0, len(need_fr), BATCH):
        chunk = need_fr[i : i + BATCH]
        for text, (_, fr) in zip(chunk, deepl(key, chunk, "FR")):
            done[text]["fr"] = fr
        save(done)
        print(f"  French: {min(i + BATCH, len(need_fr))}/{len(need_fr)}")
    cleaned = clean(done)
    save(done)
    print(f"Wrote {OUT.relative_to(ROOT)} ({len(done)} texts; {cleaned} need no translation)")


if __name__ == "__main__":
    main()
