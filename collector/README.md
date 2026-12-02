# Narrative Observatory France — Collector Guide

Complete technical and operational documentation for the Phase 1 data collection, caching, QA, and graph export pipeline (`collector/`).

---

## 1. Core Principles

1. **Collect once, re-parse from disk:** Every network response (X syndication, `twscrape` searches/replies, web articles, Telegram HTML) is written raw to `data/raw/` and recorded in `fetch_log` *before* parsing. Re-running any step never re-hits X or a website for already-fetched keys.
2. **\$0 budget & home IP only:** No paid APIs, no proxies, no IP rotation. Logged-in X scraping (`s5_forward_x.py`) runs **only from a laptop** with 1–2 throwaway accounts loaded via browser cookies (never password login from code, never on Colab).
3. **Small & deliberate:** Target 3–5 complete French cases, budgeted at `<= 80` logged-in X requests per case (`<= 400` total).
4. **Privacy & methodological honesty:**
   - Raw data (`data/`, `accounts.db`, `cookies*`, `/exports/`, `/reports/`) is strictly git-ignored.
   - Accounts with `< 10,000` followers are pseudonymised at export time (`Compte X #1`, `Compte X #2`, …), with `@handle` mentions scrubbed and X URLs rewritten to `https://x.com/i/web/status/<tweet_id>` so real handles never leak into exported JSONs.
   - Labels go on content, never people. Solid graph edges represent verified structural links; sources linked only by `NOTE_CITES` render with a distinct dotted `CITED IN NOTE` link to the noted claim; keyword-matched Telegram posts are explicitly flagged as unverified parallel context.

---

## 2. Environment Setup

> **Python >= 3.10 is required** (`twscrape` does not support Python 3.9). Tested on **Python 3.12.16**.

```bash
# From the repository root:
python3.12 -m venv .venv
.venv/bin/pip install -r requirements.txt

# Verify collector tests locally (7 tests) or run full suite (19 tests incl. Vigie):
.venv/bin/python -m pytest -v tests/test_collector.py
.venv/bin/python -m pytest -v
```

Key dependencies ([requirements.txt](../requirements.txt)):
- `httpx` + `truststore` — HTTP client using the OS native TLS trust store (fixes French gov/media sites like `lcp.fr` that omit intermediate certificates).
- `trafilatura` + `lxml_html_clean` + `beautifulsoup4` — HTML article and Telegram web-preview extraction.
- `twscrape` — Cookie-authenticated X forward expansion (Step 5).
- `pillow` — Resizes the first image per post/article to max 480 px JPEG.
- `pandas` + `langdetect` — Filters and scores the Community Notes TSV dumps.
- `networkx` — Louvain community detection used by the Vigie sentinel-network engine (`vigie/`).

---

## 3. What Data Is Saved & Where

```text
data/                          # git-ignored (stays local)
  notes/                       # Manual Community Notes downloads (notes-*.tsv, noteStatusHistory-*.tsv)
  observatory.sqlite           # Single SQLite DB with all normalized rows & fetch_log
  candidates.csv               # Top 100 ranked French Community Notes seeds (output of s1)
  raw/                         # Raw responses cached before parsing
    syndication/               #   X public syndication JSONs
    article/                   #   Cited/linked news article HTML files
    telegram/                  #   t.me/s/<channel> HTML pages
    twscrape_search/           #   X quote & URL search JSONs
    twscrape_detail/           #   X reply JSONs
    redirect/                  #   Unwrapped shortener (t.co, bit.ly, …) JSONs
  media/                       # First image per post/article, resized to <=480px JPEG

exports/                       # git-ignored local exports (<case_id>.graph.json)
reports/                       # git-ignored QA checklists (<case_id>.qa.md)
accounts.db                    # git-ignored twscrape cookie pool (NEVER commit)

viewer/public/                 # Bundled pseudonymised graphs (`~572 KB`), 35 UI thumbnails (`~1.1 MB`, 0 missing), and Vigie demo runs (`~712 KB`)
  exports/
    index.json                 # List of available *.graph.json files
    fr-001.graph.json ...      # 11 exported cases (`fr-001`..`fr-011`)
  media/
    *.jpg                      # Every .jpg referenced across all exported graphs
  vigie/
    demo_run.json              # Compact bridging run (`361,330` B)
    demo_run_naive.json        # Compact naive comparison (`361,300` B)
```

---

## 4. Database Schema (`data/observatory.sqlite`)

Initialized automatically by [db.py](db.py). All JSON columns store UTF-8 JSON strings.

| Table | Primary Key | Purpose |
|---|---|---|
| `cases` | `case_id` (`fr-001`) | Case metadata, seed tweet ID, Community Note text/URLs/timestamps, pipeline `status` |
| `posts` | `post_id` (`x:<id>`, `tg:<ch>/<msg>`, `web:<sha1>`) | Tweets, Telegram messages, and web articles with UTC timestamps, text, metrics, `quoted_id`, `reply_to_id`, `outbound_urls_json`, `media_local_path`, `discovered_by`, `discovery_order` |
| `actors` | `actor_id` (`x:<uid>`, `tg:<ch>`, `web:<domain>`) | Authors/outlets, follower counts, `is_media_or_public` (`1` for press/official or `>= 10k` followers) |
| `edges` | `edge_id` (`<TYPE>:<source>-><target>`) | Directed causal/structural edges: `QUOTES`, `REPLIES_TO`, `CITES_SOURCE`, `NOTE_CITES`, `FORWARDED`, `INFERRED` (Phase 2) |
| `fetch_log` | `(kind, key)` | Deduplication & resumability ledger (`ok`, `not_found`, `error`, `rate_limited`, `http_status`, `raw_path`) |

**Edge direction convention:** `source = upstream (older)` → `target = downstream (newer)`. For example, if tweet `Q` quotes tweet `T`, the edge is `QUOTES: T -> Q` with `delta_t_ms = Q.created_ms - T.created_ms`.

---

## 5. Step-by-Step Collection Guide

### Step 0 — Download Community Notes Data (Manual, Once)

1. Log in to X (`https://x.com`) in your browser.
2. Open **`https://x.com/i/communitynotes/download-data`**.
3. Download **only**:
   - **Notes** (`notes-00000.zip` … `notes-00004.zip`)
   - **Note Status History** (`noteStatusHistory-00000.zip`)
   - *(Do **not** download `ratings-*.zip` — they are huge and unused.)*
4. Unzip all `.tsv` files into `data/notes/`.

### Step 1 — Filter & Rank French Candidates (`s1_notes_seed.py`)

```bash
.venv/bin/python -m collector.s1_notes_seed
```

What it does:
- Prints actual TSV column headers and joins `notes-*.tsv` with `noteStatusHistory-*.tsv`.
- Keeps notes with `currentStatus == "CURRENTLY_RATED_HELPFUL"`, a misleading classification (excluding `NOT_MISLEADING`), `>= 1` URL in `summary`, and `createdAtMillis >= 2025-01-01` (configured in [config.yaml](../config.yaml)).
- Filters to French notes (`lang == 'fr'`) or French cited domains (`.fr`, `lemonde.fr`, `franceinfo.fr`, `assemblee-nationale.fr`, `gouv.fr`, etc.), falling back to English only if `< 3` French candidates exist.
- Scores each candidate (`+3` French note, `+2` French domain, `+2` missing context / outdated info, `+1` per extra URL capped at `+3`, `-2` if the only URL is Wikipedia or a fact-check site) and writes the top 100 to `data/candidates.csv`.

**Human selection step:** Inspect `data/candidates.csv` and pick 3–5 cases where:
1. The seed tweet is still live (not deleted/tombstoned).
2. The cited URLs include the original primary/press source (not just a debunk).
3. The story is understandable in 10 seconds.

Add them to [cases.yaml](../cases.yaml):

```yaml
cases:
  - case_id: fr-001
    title: "Amendement I-1358 : taxe au Go"
    seed_tweet_id: "2117509892575821965"
    note_id: "2117581858607165753"
    window_days_before: 7
    window_days_after: 14
    telegram_channels: []        # optional public channels, e.g. ["stratpol"]
    telegram_queries: []         # optional keywords for t.me/s/<ch>?q=<kw>
```

---

### Step 2 — Get X Cookies & Load `accounts.db` (Only Required for Step 5)

> Never put your main X account or password in code. Use 1–2 throwaway accounts with **cookies only**.

1. Log in to a throwaway X account in a normal browser (follow a few news accounts and browse briefly).
2. Open DevTools on `https://x.com` (`Cmd + Option + I` on macOS, `Ctrl + Shift + I` on Windows/Linux):
   - **Chrome / Brave / Edge:** **Application** tab → **Storage → Cookies → `https://x.com`**.
   - **Firefox:** **Storage** tab → **Cookies → `https://x.com`**.
3. Copy the **Value** of:
   - `auth_token`
   - `ct0`
4. Load the cookies into `accounts.db` from your terminal (never commit `accounts.db`):

```bash
.venv/bin/python -c '
import asyncio
from twscrape import AccountsPool

async def main():
    pool = AccountsPool("accounts.db")
    await pool.add_account(
        username="throwaway_1",
        password="",
        email="",
        email_password="",
        cookies="auth_token=PASTE_AUTH_TOKEN; ct0=PASTE_CT0",
    )
    print([(a.username, a.active) for a in await pool.get_all()])

asyncio.run(main())
'
```

---

### Steps 2–9 — Run the Collector Pipeline (`run_case.py`)

Run **one case at a time**, starting with the no-login dry run if desired:

```bash
# No X login required (hydrates seed, backward chain, and source articles):
.venv/bin/python -m collector.run_case --case fr-001 --until sources

# Full pipeline (skips cached steps, runs X forward expansion, Telegram, edges, export, QA):
.venv/bin/python -m collector.run_case --case fr-001
```

#### What each module does

| Module | What it scrapes / computes | Auth |
|---|---|---|
| [s2_hydrate.py](s2_hydrate.py) | Hydrates a single tweet via `cdn.syndication.twimg.com/tweet-result` (expands `t.co`, downloads first image, logs missing fields) | None |
| [s3_backward.py](s3_backward.py) | Walks `quoted_id` and `reply_to_id` upstream up to depth 10; records `missing` placeholders for deleted parents | None |
| [s4_sources.py](s4_sources.py) | Fetches non-social URLs from Community Notes & tweets using original working URLs + `truststore`, extracts title/date/lead/`og:image` with `trafilatura` | None |
| [s5_forward_x.py](s5_forward_x.py) | Uses `twscrape` for up to 5 key tweets per case: `quoted_tweet_id:<id>` (`Top`, then `Latest` only if `Top >= 15`), `url:"<domain/path>"` within case window (top 2 valid sources), and replies (25 for seed, 15 for others); skips unused thumbnail downloads on non-rendered forward posts | Cookies (`accounts.db`) |
| [s6_telegram.py](s6_telegram.py) | Optional public channel scraper (`https://t.me/s/<channel>?q=<kw>` or `?before=<id>`); extracts timestamp, text, links, views, forwarded-from, first image | None |
| [s7_edges.py](s7_edges.py) | Idempotently rebuilds all structural edges (`QUOTES`, `REPLIES_TO`, `CITES_SOURCE`, `NOTE_CITES`, `FORWARDED`) and checks causal order (`delta_t_ms >= 0`) | Offline |
| [s9_export.py](s9_export.py) | Prunes for display, pseudonymises `<10k`-follower accounts (rewriting `url` to `/i/web/status/<id>` and scrubbing mentions), strips non-UI image paths, writes `exports/<case_id>.graph.json`, and `run_case.py` syncs every UI-referenced `.jpg` (`0` dangling paths) to `viewer/public/` | Offline |
| [s10_ecosystem.py](s10_ecosystem.py) | Exports every account and source across all cases (who quoted, replied to or cited whom, roles per case, Note sources) to `exports/ecosystem.json` and `viewer/public/exports/ecosystem.json` for Universe. Private accounts get a stable alias and no handle, name or follower count. Run with `python -m collector.s10_ecosystem`; add `--synthetic 1500` to fill the map with SYNTHETIC accounts for demos at scale (each flagged `synthetic`, never named, excluded from the findings; `--seed` fixes the draw) | Offline |
| [s8_qa.py](s8_qa.py) | Runs the 9-point QA checklist and writes `reports/<case_id>.qa.md`; marks case `qa_ok` if all checks pass | Offline |

#### Anti-blocking & Rate-Limit Protections (`s5_forward_x.py`)
- **Strictly sequential** (1 request at a time, zero concurrency).
- **Human-like jitter:** random `5–10 s` sleep between every X request, plus an extra `15–25 s` cooldown every 10 requests.
- **Hard caps:** `80` requests/case, `400` requests total (configured in [config.yaml](../config.yaml)).
- **Fail-safe stop:** Any HTTP `429`, `401`/`403`, lock, checkpoint, or rate-limit message logs `rate_limited` in `fetch_log` and raises `StopCollection` cleanly so you can resume later with zero lost work.

---

## 6. Export Format (`exports/<case_id>.graph.json`)

```json
{
  "case": {
    "id": "fr-001",
    "title": "Amendement I-1358 : taxe au Go",
    "note": { "text": "...", "created_iso": "...", "first_shown_iso": "..." }
  },
  "nodes": [
    {
      "id": "x:2117509892575821965",
      "kind": "post",
      "platform": "x",
      "lane": "x",
      "time_iso": "2026-11-03T06:51:14Z",
      "title": "First 140 chars...",
      "text": "Full text...",
      "author": "AuroreLalucq",
      "metrics": { "likes": 132, "retweets": 50, "quotes": 0, "replies": 44, "views": 0 },
      "image": "media/x_2117509892575821965.jpg",
      "url": "https://x.com/...",
      "has_note": true,
      "discovery_order": 0,
      "role": "seed"
    }
  ],
  "edges": [
    {
      "id": "QUOTES:x:1->x:2",
      "source": "x:1",
      "target": "x:2",
      "type": "QUOTES",
      "delta_t_ms": 251990000,
      "confidence": 1.0,
      "weight": 4.2
    }
  ],
  "events": [
    { "t": 0, "op": "add_node", "id": "x:2117509892575821965" }
  ]
}
```

**Display pruning rules (raw data in SQLite is never deleted):**
- Always kept: web sources, Telegram posts, seed tweet, backward chain, bridge tweets (first post citing a source), any tweet quoted by others, and the top 25 posts by engagement `E = 3*quotes + 2*retweets + likes`.
- Remaining posts are collapsed into `echo` nodes per parent (`+22 replies`, `+18 shares`).

---

## 7. QA Checklist (`reports/<case_id>.qa.md`)

Every case is automatically checked on 9 criteria:
1. Seed tweet hydrated with non-empty text and parsed UTC timestamp.
2. Backward chain complete (`seed` + `backward` posts have no unresolved parent/quoted IDs).
3. At least 1 source article with title and date.
4. Every edge endpoint exists in `posts`.
5. No null or future timestamps (except explicitly flagged undated articles / missing tombstones).
6. Causal order respected (`delta_t_ms >= 0`) on all edges.
7. `>= 80%` of exported nodes have a local image or are intentionally imageless.
8. Visible node count between `15` and `80`.
9. Total X requests within configured cap (`<= 400`).

---

## 8. Known Gotchas & Troubleshooting

- **`twscrape` won't install on macOS default Python 3.9:** Use Python 3.10+ (e.g. `uv venv --python 3.12 .venv` or Homebrew `python@3.12`).
- **`SSL: CERTIFICATE_VERIFY_FAILED` on French sites (`lcp.fr`):** Solved by `truststore` (`truststore.inject_into_ssl()` in `s4_sources.py`).
- **DNS errors on `www.`-stripped domains (`assemblee-nationale.fr`):** `s4_sources.py` uses `canonical_url` for the `web:<sha1>` ID but fetches and stores the original working URL (with `www.`).
- **Syndication missing metrics:** X's public syndication endpoint omits `retweet_count`, `quote_count`, `views`, and `user.followers_count`; these are logged in QA and enriched when Step 5 (`twscrape`) runs.
- **Anti-bot `403` on some outlets (e.g. `ouest-france.fr`):** Logged as `error` in `fetch_log`; never guess dates or content for failed articles.
- **Disk space:** `data/notes/*.zip` (`~750 MB`) and `*.tsv` (`~2.4 GB`) can be safely deleted after you finish choosing cases in `cases.yaml`.
