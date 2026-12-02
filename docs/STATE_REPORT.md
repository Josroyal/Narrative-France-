# State of the Project Report — Narrative Observatory France

**Repository:** `Disinformation-Hackathon` (Team MX7 · Artefact Adopt AI Hackathon · Challenge 4)  
**Base commit:** `ac21b13` (`main`, plus uncommitted credibility fixes, lean UI-only media sync, Vigie M1–M3 engine + audit fixes, and updated documentation)  
**Secrets & credential files check (existence only, contents not read):** `accounts.db`: EXISTS; `.env`: NOT FOUND; `cookies*`: NOT FOUND.

---

### 1. One-paragraph summary

Narrative Observatory France currently consists of three implemented components plus static local artifacts and an unintegrated HTML prototype: (1) a Python 3.12 CLI data collector (`collector/`) that filters X Community Notes TSV dumps (`s1`), hydrates seed tweets and backward `quoted_id`/`reply_to_id` chains via X's public syndication endpoint (`s2`–`s3`), scrapes cited web articles via `httpx` and `trafilatura` (`s4`), expands forward X quotes, URL shares, and replies via cookie-authenticated `twscrape` (`s5`), extracts directly linked or keyword-watched public `t.me/s/` Telegram messages (`s6`), builds deterministic edges (`s7`), exports pruned, URL-pseudonymised `<case_id>.graph.json` files (`s9`), writes per-case Markdown QA checklists (`s8`), and copies the exported graphs plus all `35` UI-referenced `.jpg` thumbnails (`0` missing) into `viewer/public/` (`run_case.py`); (2) a client-side React 18 / TypeScript / `@xyflow/react` viewer (`viewer/`) that opens in a cross-case `Universe` canvas (`UniverseView`, dynamic date range across loaded cases) and drills into an animated dynamic-column causal `Case View` canvas (`App.tsx` + `layout.ts`, distinguishing `CITED IN NOTE` dotted edges from source citations); and (3) a deterministic pure-Python Vigie sentinel-network engine (`vigie/`) implementing Challenge 4 mechanics **M1** (independent corroboration across `k=3` Louvain communities), **M2** (self-audit Jaccard + same-community burst cluster capping), and **M3** (decoy canaries and weight decay) with bridging vs. naive comparison exports (`demo_run.json` & `demo_run_naive.json`, `< 400 KB` each, synced to `viewer/public/vigie/`). ML/embedding narrative tracking, LLM DISARM technique tagging, Telegram tipline bot ingestion, STIX/DISARM export, sentinel feedback, Vigie viewer UI panels, governance charter docs, and any backend/API service remain unimplemented in the active codebase.

---

### 2. Repository map

#### Top-level directories and files

| Path | Purpose | Line count / size | Tracked / state |
|---|---|---|---|
| `collector/` | Active Phase 1 Python ingestion, caching, edge-building, QA, and JSON export pipeline | 3,828 Python lines + 277-line `README.md` | Tracked in git (modified locally) |
| `vigie/` | Pure-Python Challenge 4 sentinel-network engine (M1 + M2 + M3), deterministic demo scenario & CLI | 1,513 Python lines + 96-line `config.yaml` | New untracked package |
| `viewer/` | Active React 18 + Vite + Tailwind v4 + `@xyflow/react` static visualization app | 2,912 TS/TSX lines + 116 CSS lines | Tracked (incl. `viewer/public/`) |
| `tests/` | `pytest` unit & integration test suite (`tests/test_collector.py`, `tests/test_vigie.py`) | 917 lines (19 tests: 7 collector + 12 Vigie) | Tracked + new `test_vigie.py` |
| `docs/` | Documentation folder containing `docs/case-study-fr-006.md`, `docs/STATE_REPORT.md`, `.gitkeep` | 163 lines (`fr-006` study) + state report | Tracked + untracked `STATE_REPORT.md` |
| `prototype/` | Early standalone HTML/JS/CDN mockup (`prototype/mockups/index.html`) + `prototype/README.md`; empty `prototype/notebooks/` | 1,695 lines (`index.html`), 20 lines (`README.md`) | Tracked in git |
| `backend/` | Empty scaffold directories (`api/`, `models/`, `services/`) | 0 files | Empty dirs (untracked/empty) |
| `frontend/` | Empty scaffold directories (`public/`, `src/`) | 0 files | Empty dirs |
| `src/` | Empty scaffold directories (`analysis/`, `anti_infiltration/`, `tracking/`) | 0 files | Empty dirs |
| `scripts/` | Placeholder directory containing `.gitkeep` | 0 code lines | Tracked (`.gitkeep`) |
| `scrapers (unused)/` | Superseded/empty subdirs (`bluesky/`, `gdelt/`, `rss/`, `sentinel_edge/`, `telegram/`, `twitter/`) | 0 files | Empty dirs |
| `data/` | Local SQLite DB (`2.1M`), raw fetch cache (`19M`), thumbnails (`5.4M`), `candidates.csv` (`140K`), Community Notes TSV/ZIP dumps (`3.1G`) | 3.1G+ local | Git-ignored (`/data/`) |
| `exports/` | Exported `<case_id>.graph.json` (`fr-001`..`fr-011`, `572K`) + `exports/vigie/` (`demo_run*.json`, `712K`) | 572K + 712K local | Git-ignored (`/exports/`) |
| `viewer/public/vigie/` | Compact bridging (`361,330` B) & naive (`361,300` B) Vigie runs synced identically for the viewer | 712K (2 files) | New untracked viewer assets |
| `reports/` | Generated QA checklists (`fr-001.qa.md`..`fr-011.qa.md`) | 44K (11 files) | Git-ignored (`/reports/`) |
| `config.yaml`, `cases.yaml`, `requirements.txt`, `README.md`, `accounts.db` | Root config (`39` L), 11 case definitions (`91` L), 13 Python `==` deps (`networkx==3.7` added), overview, twscrape cookie SQLite DB | Local `accounts.db` | Configs tracked; `accounts.db` git-ignored |

#### `collector/` modules

| File | Purpose | LOC (`wc -l`) | Callers |
|---|---|---|---|
| `collector/__init__.py` | Loads `config.yaml`, `cases.yaml`, and resolves repo-relative paths (`ROOT_DIR`, `load_config`, `load_cases`, `resolve_path`) | 32 | All `collector/*` modules |
| `collector/cache.py` | Disk-first raw fetch cache (`cached_fetch`), `safe_filename`, and `StopCollection` exception on 429/rate-limit | 106 | `s2_hydrate`, `s4_sources`, `s6_telegram`, `urls`, `tests/test_collector.py` |
| `collector/db.py` | SQLite schema DDL (`SCHEMA_SQL`) and upsert/query helpers (`cases`, `posts`, `actors`, `edges`, `fetch_log`) | 337 | All pipeline steps + tests |
| `collector/media.py` | Downloads first image (`save_first_image`), resizes to max 480px JPEG (`data/media/`), computes 64-bit `dHash` (`compute_dhash`, `hamming_distance`) | 140 | `s2_hydrate`, `s4_sources`, `s5_forward_x`, `s6_telegram` |
| `collector/timeutil.py` | Parses datetime / epoch / X / ISO-8601 / GDELT / YYYY-MM-DD timestamps to `(epoch_ms, iso_utc)` (`normalize`) | 86 | `s1`, `s2`, `s4`, `s5`, `s6`, `s9`, tests |
| `collector/urls.py` | URL regex extraction, shortener redirect unwrapping (`unwrap_redirect`), canonicalization (`canonicalize` -> `x:<id>` or normalized URL), `web_post_id` | 189 | `s1`, `s2`, `s4`, `s5`, `s6`, `s7`, tests |
| `collector/s1_notes_seed.py` | Filters X Community Notes TSVs (`notes-*.tsv`, `noteStatusHistory-*.tsv`) into `data/candidates.csv`; provides `load_note_metadata` | 273 | CLI (`__main__`), `run_case.py`, tests |
| `collector/s2_hydrate.py` | Computes `react-tweet` syndication token (`compute_syndication_token`), fetches `cdn.syndication.twimg.com`, stores `posts`/`actors` | 279 | `run_case.py`, `s3_backward.py`, tests |
| `collector/s3_backward.py` | BFS backward walk along `quoted_id` and `reply_to_id` from seed up to `max_backward_depth` (`run_backward`) | 106 | `run_case.py` |
| `collector/s4_sources.py` | Fetches non-social URLs from Community Notes & collected posts, extracts text/date/`og:image` via `trafilatura` + `bs4`, builds source edges | 298 | `run_case.py` |
| `collector/s5_forward_x.py` | Cookie-authenticated `twscrape` search for quotes, source-article URL shares, and replies (`run_forward`), skipping unused thumbnail downloads | 470 | `run_case.py` |
| `collector/s6_telegram.py` | Scrapes directly cited `t.me/s/<ch>/<id>` posts (`fetch_cited_telegram_posts`) and optional watchlisted `t.me/s/<ch>` channels (`run_telegram`) | 472 | `run_case.py`, `s7_edges` (`extract_telegram_msg_refs`) |
| `collector/s7_edges.py` | Deletes and rebuilds all case structural edges (`QUOTES`, `REPLIES_TO`, `CITES_SOURCE`, `NOTE_CITES`, `FORWARDED`) with causal check | 113 | `run_case.py`, tests |
| `collector/s8_qa.py` | Executes 9 QA checks on DB + exported graph and writes `reports/<case_id>.qa.md`; marks case `qa_ok` if all pass | 214 | `run_case.py`, tests |
| `collector/s9_export.py` | Prunes graph, rewrites aliased `<10k` actor `url`s to `/i/web/status/<id>`, strips non-rendered images, builds `events` & `graph.json` | 478 | `run_case.py`, tests |
| `collector/run_case.py` | CLI orchestrator (`--case`, `--until`) running `s2`..`s9`, plus `sync_viewer_assets` preserving every `.jpg` referenced by any exported `graph.json` | 235 | CLI (`python -m collector.run_case`) |

#### `vigie/` modules

| File | Purpose | LOC (`wc -l`) | Callers |
|---|---|---|---|
| `vigie/__init__.py` | Resolves `ROOT_DIR`, loads `vigie/config.yaml`, and loads case evidence from `exports/` with fallback to `viewer/public/exports/` | 29 | `vigie/*`, `tests/test_vigie.py` |
| `vigie/model.py` | Frozen dataclasses `Sentinel`, `VouchEdge`, `Signal`, `Confirmation`, `Event`, `FlaggedCluster`, `SignalStatus` (public serializers strip private fields) | 108 | `vigie/engine.py`, `vigie/scenario.py`, `vigie/simulate.py`, tests |
| `vigie/communities.py` | Lazy Louvain community detection (`networkx.community.louvain_communities`, fixed seed) over the vouch graph | 60 | `vigie/engine.py` |
| `vigie/audit.py` | M2 coordination detection: pairwise Jaccard (`>= 0.75`, `>= 2` shared signals) + same-community burst (`>= 6` within `5.0s`), plus proportional `cluster_cap` weight scaling | 162 | `vigie/engine.py`, tests |
| `vigie/engine.py` | Pure incremental `apply(state, event) -> (state, derived)`, M1 `k=3` bridging vs naive quorum scoring, M3 canary decay, `SETUP_EVENT_TYPES` filtering, delta snapshot builder (`build_initial_snapshot`, `record_delta_snapshot`) | 544 | `vigie/simulate.py`, `tests/test_vigie.py` |
| `vigie/scenario.py` | Builds deterministic demo scenario: `300` honest sentinels (5 cohorts) + `200` attackers, real signals (`fr-006`, `fr-001`, `fr-010`), 3 canaries, 1 red-team burst, Act 1–4 timeline | 426 | `vigie/simulate.py`, tests |
| `vigie/simulate.py` | CLI (`python -m vigie.simulate --seed 42 --hero fr-006`) running bridging & naive modes and writing compact `separators=(",", ":")` JSONs synced to `viewer/public/vigie/` | 184 | CLI, tests |
| `vigie/config.yaml` | Externalized thresholds & scenario parameters (`naive_threshold: 12`, `k_communities: 3`, `cluster_cap: 1.0`, `canary_penalty: 0.1`, etc.) | 96 | `vigie/__init__.py` |

#### `viewer/src/` modules

| File | Purpose | LOC (`wc -l`) | Callers |
|---|---|---|---|
| `viewer/src/main.tsx` | Mounts React `StrictMode` root with `@xyflow/react/dist/style.css` and `index.css` | 11 | `viewer/index.html` |
| `viewer/src/types.ts` | TypeScript interfaces (`CaseGraph`, `GraphNodeData`, `ClusterNodeData`, `StageNodeData`, `GraphEdgeData`, `GraphEvent`) | 86 | All `viewer/src/` TS/TSX files |
| `viewer/src/App.tsx` | Top-level header, `Universe` / `Case View` mode toggle, `/exports/index.json` loader, dynamic date badge, playback timer, `ReactFlow` Case View canvas, `SAMPLE_GRAPH` fallback | 539 | `main.tsx` |
| `viewer/src/layout.ts` | `buildEditorialLayout()` mapping `CaseGraph` into dynamic-width editorial columns (`fr-011` overlap fixed), data-faithful `CITED IN NOTE` dotted edges (`fr-006`), spread clusters, mini-cards, and assembly `events` | 585 | `App.tsx` |
| `viewer/src/physics.ts` | `estimateNodeBox()` and `stepRepulsion()` damped AABB bounding-box overlap repulsion + soft home-spring solver | 140 | `App.tsx` |
| `viewer/src/components/UniverseView.tsx` | Multi-case `Universe` canvas (`CaseDossierNode`, `SatelliteMiniNode`, `UniverseEdge`), Free/Timeline/Virality modes, shared domain/author edges, repulsion loop | 817 | `App.tsx` |
| `viewer/src/components/CustomNodes.tsx` | React Flow node renderers: `StageNode`, `SourceNode`, `PostNode`, `NoteNode`, `ClusterNode`, `MiniPostNode`, `MissingNode` | 595 | `App.tsx` (`nodeTypes`) |
| `viewer/src/components/CustomEdge.tsx` | Bezier edge renderer (`CustomEdge`) mapping `EdgeType` (`CITED IN NOTE`, `CLUSTER`, etc.) to distinct colors, dash/dot styles, stroke widths, and pill labels | 139 | `App.tsx` (`edgeTypes`) |
| `viewer/src/index.css` | Tailwind v4 `@import`, body `#0A0C10`, font utility classes (`.font-mono-label`, `.font-editorial`), keyframes, `.react-flow__controls` dark overrides | 116 | `main.tsx` |

#### Verified baseline commands (trimmed output)

- `git log --oneline -20`:
```text
ac21b13 (HEAD -> main, origin/main, origin/HEAD) fix image scrapping and upd case fr6
f920f06 upd case fr6
b34b85f check fr case 6 telegram
acc7676 docs: add collector README guide
31e0d43 scrapper and initial UI mvp
ab3fcd7 some mvp tool ideas
9a6aaab upd folder structure
8d52c70 Initial commit
```
- `git status -s` (prior to creating `docs/STATE_REPORT.md`): clean (`0` lines).
- Directory tree (`tree` binary absent on host: `zsh:1: command not found: tree`; equivalent `find . -maxdepth 3 -not -path '*/node_modules*' -not -path '*/.venv*' -not -path '*/data*' -not -path '*/__pycache__*' -not -path '*/.git*' -not -path '*/dist*' | sort`, trimmed):
```text
./README.md, ./accounts.db, ./cases.yaml, ./config.yaml, ./requirements.txt
./backend/{api,models,services}
./collector/{__init__.py,README.md,cache.py,db.py,media.py,run_case.py,s1_notes_seed.py..s9_export.py,timeutil.py,urls.py}
./docs/{case-study-fr-006.md}
./exports/fr-001.graph.json .. fr-011.graph.json
./frontend/{public,src}
./prototype/{README.md,mockups/index.html,notebooks}
./reports/fr-001.qa.md .. fr-011.qa.md
./scrapers (unused)/{bluesky,gdelt,rss,sentinel_edge,telegram,twitter}
./scripts/.gitkeep
./src/{analysis,anti_infiltration,tracking}
./tests/test_collector.py
./viewer/{index.html,package.json,package-lock.json,tsconfig.json,vite.config.ts,public/{exports,media},src/{App.tsx,index.css,layout.ts,main.tsx,physics.ts,types.ts,components/{CustomEdge.tsx,CustomNodes.tsx,SideDrawer.tsx,UniverseView.tsx}}}
```
- `.venv/bin/python -m pytest -v`:
```text
============================= test session starts ==============================
platform darwin -- Python 3.12.16, pytest-9.2.0, pluggy-1.7.0
collected 19 items
tests/test_collector.py (7 passed) + tests/test_vigie.py (12 passed)
=================== 19 passed, 1 warning in 87.16s (0:01:27) ===================
```
- `cd viewer && npm run build`: succeeds cleanly after removing `SideDrawer.tsx` and `elkjs` (run alongside the 5 credibility fixes).

---

### 3. Data pipeline (collector), step by step

| Step / Module | Input | Output | External source hit | Caching behavior | Rate-limit / anti-blocking | Known failure modes (with code refs) |
|---|---|---|---|---|---|---|
| **s1** (`s1_notes_seed.py`) | `data/notes/notes-*.tsv`, `noteStatusHistory-*.tsv`; `load_note_metadata(note_id)` on `run_case` | `data/candidates.csv` (top 100 ranked); dict returned to `run_case._ensure_case_in_db` | None (local TSV dumps) | None (reads TSVs directly via `pandas.read_csv`) | N/A | Raises `SystemExit` if `notes-*.tsv` or `noteStatusHistory-*.tsv` absent (`main`); falls back to English candidates if `< 3` French candidates exist (`process_notes`); `load_note_metadata` loads entire multi-GB TSVs into RAM per new case insert; `langdetect` fails `< 15` chars -> `"unknown"`. |
| **s2** (`s2_hydrate.py`) | `tweet_id`, `case_id` (`hydrate_tweet`) | `posts` row (`x:<id>`), `actors` row, optional `data/media/x_<id>.jpg` | `https://cdn.syndication.twimg.com/tweet-result` + first image URL (`save_first_image`) | `cached_fetch(..., kind="syndication", ext="json")` -> `data/raw/syndication/<tid>.json` + `fetch_log`; media logged as `kind="media"` keyed by URL | Stops via `StopCollection` on HTTP 429 (`_fetch`, `save_first_image`); uses `delays.http_timeout_sec` (`10.0s`), no sleep between syndication calls | **No `twscrape` fallback** despite module docstring (`s2_hydrate.py:1` vs `hydrate_tweet` implementation); writes `"status": "missing"` placeholder post on HTTP 404/410/`TweetTombstone`/error/JSON failure (`hydrate_tweet:259-279`); frequently lacks `followers_count`, `views`, `quote_count`, `retweet_count`, `quoted_tweet` in syndication payloads (tracked by `EXPECTED_SYNDICATION_FIELDS`). |
| **s3** (`s3_backward.py`) | `case_id`, seed tweet (`run_backward`), `max_backward_depth` (`10`) | Hydrated ancestor `posts`/`actors` (`discovered_by="backward"`) and `QUOTES` / `REPLIES_TO` `edges` | Indirectly via `s2_hydrate.hydrate_tweet` (`syndication`) | Inherited from `s2_hydrate` (`fetch_log` + `data/raw/syndication`) | Inherited from `s2_hydrate` | Stops traversal along any branch whose parent returns `"missing"` (`created_ms=None`) or hits `depth >= max_depth` (see `fr-011` missing ancestor `x:2113358738069352598`). |
| **s4** (`s4_sources.py`) | `cases.note_urls_json` and `posts.outbound_urls_json` excluding `SOCIAL_HOSTS` (`run_sources`) | `posts` rows (`web:<sha1[:16]>`), `actors` rows (`web:<domain>`), `NOTE_CITES` & `CITES_SOURCE` `edges`, `data/media/web_*.jpg` | Shortener hosts (`urls.unwrap_redirect` -> `t.co`, `bit.ly`, etc.) + article URLs (`httpx.Client`) | `cached_fetch(kind="redirect")` and `cached_fetch(kind="article", ext="html")` -> `data/raw/article/<canon>.html` + `fetch_log` | `StopCollection` on HTTP 429 (`fetch_and_store_article`, `unwrap_redirect`); calls `truststore.inject_into_ssl()` on import; `http_timeout_sec=10.0` | On HTTP >= 400 / 404 / paywall / network `HTTPError`, writes empty placeholder post (`created_ms=None`, `text=""`, `metrics={"status": status}`); `trafilatura.extract_metadata` sometimes fails to extract publication date (`undated_articles` in `fr-001, 004, 005, 007, 008, 011`). Currently `fetch_log` has `8` `article|error` and `3` `article|not_found` out of `62`. |
| **s5** (`s5_forward_x.py`) | `case_id`, up to 5 key tweets (`select_key_tweets`: seed + backward with `quotes>=1` or `likes>=50`), top 2 valid web sources (`run_forward`) | Forward `posts`/`actors` (`forward_quote`, `forward_url`, `forward_reply`), skipping unused thumbnail downloads on non-rendered forward posts | Authenticated X GraphQL via `twscrape.API("accounts.db")` (`api.search` Top/Latest, `api.tweet_replies`) | `_cached_async_fetch` (`kind="twscrape_search"`, `kind="twscrape_detail"`) -> `data/raw/twscrape_*/*.json` + `fetch_log` (status `ok`/`error`/`rate_limited`, **never writes `not_found`**) | Checks `max_x_requests_per_case` (`80`) per run & `max_x_requests_total` (`400`) across `fetch_log`; **clamps** `delay_min >= 5.0`, `delay_max >= 10.0`, `max_replies <= 25` (`_run_forward_async:238-240`); sleeps `uniform(delay_min, delay_max)` + `15..25s` cooldown every 10th request; raises `StopCollection` on `429/rate/lock/checkpoint/suspend/401/403/no active` | `accounts.db` missing or empty active pool raises `RuntimeError` or `StopCollection`; `config.yaml` keys `switch_account_every`, `max_quote_pages`, `max_url_search_pages` are ignored; `_cached_async_fetch` passes `account=None` so `fetch_log.account` is always `NULL`; **no tweet-URL search fallback** when `quoted_tweet_id:` returns 0 items; `requests_this_run` resets to `0` on resume if case status wasn't saved as `forward_done`. |
| **s6** (`s6_telegram.py`) | (A) `t.me/<ch>/<id>` regex matches in `note_urls_json` + case `outbound_urls_json`; (B) optional `telegram_channels` + `telegram_queries` from `cases.yaml` | `posts` (`tg:<channel>/<id>`), `actors` (`tg:<channel>`), `data/media/tg_*.jpg`, `raw/telegram/*.html` | `https://t.me/s/{ch}/{id}`, `https://t.me/s/{ch}?q={q}`, or `?before={n}` | `cached_fetch(kind="telegram", ext="html")` -> `data/raw/telegram/*.html` + `fetch_log` (`4` cached rows in DB) | `StopCollection` on HTTP 429; uses `http_timeout_sec=10.0`; no explicit inter-page sleep; Mode A/B capped at `max_matches_per_channel=4` / `max_pages_per_channel=10` | Path A relies on `.tgme_widget_message[data-post]` HTML scraping; Path B requires in-window post AND (`exact_url_match` OR 4-word `_source_phrases` match OR `dHash` Hamming distance `<= 8`). Note: `s6` uses `compute_dhash` only on existing non-tg images, and when `queries` is set (`fr-004`, `fr-005`), skips Mode B `?before=` pagination completely (`continue` at line 425). |
| **s7** (`s7_edges.py`) | All `posts` rows for `case_id` + `cases.note_urls_json` (`build_edges`) | Deletes existing `edges` for `case_id` and inserts deduplicated rows in `edges` | None (pure SQLite + `canonicalize(..., unwrap=False)`) | Idempotent DB rebuild from `posts` | N/A | Drops any `CITES_SOURCE`, `NOTE_CITES`, or `FORWARDED` edge with `delta_t_ms < 0` (`build_edges:48-54`), while **keeping** `REPLIES_TO`/`QUOTES` negative deltas; `FORWARDED` only matches `cand.actor_id.lower().endswith(forwarded_from.lower())`, brittle if Telegram channel display name differs from handle slug. |
| **s8** (`s8_qa.py`) | DB `cases`/`posts`/`edges`/`fetch_log`, exported `graph.json`, `raw/syndication/*.json` (`run_qa`) | Writes `reports/<case_id>.qa.md`; sets `cases.status = "qa_ok"` if all 9 checks pass | None | Reads local DB + files | N/A | Check #9 (`c9_pass`) checks global `fetch_log` count (`total_x <= 400`) rather than per-case requests (`80`). |
| **s9** (`s9_export.py`) | DB `cases`/`posts`/`edges`/`actors` (`export_case`) | Writes `exports/<case_id>.graph.json` (`case`, `nodes`, `edges`, `events`) | None | Pure DB read + file write | N/A | `keep_ids` keeps all web, telegram, seed, backward, quoted-sources, earliest `CITES_SOURCE` bridge per source, plus `top_engagement_keep` (`25`); does **not** enforce `target_max_nodes` (`80`); collapses pruned nodes into `echo:` aggregates (loses nested pruned depth >1); strips non-UI image references so exports and synced viewer media stay aligned; rewrites aliased `<10k` actor `url`s to `https://x.com/i/web/status/<tweet_id>`. |
| **Orchestrator** (`run_case.py`) | `--case <id>` from `cases.yaml`, `--until <stage>` (`hydrate`..`qa`) | Runs `s2`..`s7`, `s9`, `s8`, and `sync_viewer_assets()` -> `viewer/public/exports/` & `viewer/public/media/` | Indirect via `s2`–`s6` | Skips `hydrate` if `status != 'new'`, `backward` if not in `('new','hydrated')`, `forward` if in `('forward_done','qa_ok')`; catches `StopCollection` | Stops on `StopCollection` (`try/except StopCollection`) | **Runs Step 9 (`export`) BEFORE Step 8 (`qa`)**, so `qa` inspects the exported JSON; `sync_viewer_assets()` collects every `.jpg` referenced across all exported `exports/*.graph.json` files (`0` dangling references). |

#### SQLite schema (`data/observatory.sqlite`) and row counts

```sql
CREATE TABLE cases (
  case_id TEXT PRIMARY KEY,
  title TEXT,
  seed_tweet_id TEXT,
  note_id TEXT,
  note_text TEXT,
  note_urls_json TEXT,
  note_classification_json TEXT,
  note_created_ms INTEGER,
  note_first_shown_ms INTEGER,
  language TEXT,
  status TEXT
);
CREATE TABLE posts (
  post_id TEXT PRIMARY KEY,
  platform TEXT,
  case_id TEXT,
  actor_id TEXT,
  url TEXT,
  created_ms INTEGER,
  created_iso TEXT,
  text TEXT,
  lang TEXT,
  metrics_json TEXT,
  quoted_id TEXT,
  reply_to_id TEXT,
  conversation_id TEXT,
  outbound_urls_json TEXT,
  media_remote_json TEXT,
  media_local_path TEXT,
  has_community_note INTEGER,
  discovered_by TEXT,
  discovery_order INTEGER,
  raw_ref TEXT
);
CREATE TABLE actors (
  actor_id TEXT PRIMARY KEY,
  platform TEXT,
  handle TEXT,
  display_name TEXT,
  followers INTEGER,
  is_media_or_public INTEGER,
  raw_ref TEXT
);
CREATE TABLE edges (
  edge_id TEXT PRIMARY KEY,
  case_id TEXT,
  source_id TEXT,
  target_id TEXT,
  edge_type TEXT,
  delta_t_ms INTEGER,
  confidence REAL,
  evidence TEXT
);
CREATE TABLE fetch_log (
  kind TEXT,
  key TEXT,
  status TEXT,
  http_status INTEGER,
  raw_path TEXT,
  fetched_iso TEXT,
  account TEXT,
  PRIMARY KEY (kind, key)
);
```

Actual row counts (`sqlite3 data/observatory.sqlite`):
```text
cases|11
posts|768
actors|684
edges|760
fetch_log|283
```
Breakdown across rows:
- `cases`: **11** (all `status='qa_ok'`)
- `posts`: **768** (`x`: 705, `web`: 62, `telegram`: 1; `"missing"` status placeholders: 1 [`fr-011` `x:2113358738069352598`]; `created_ms IS NULL`: 14)
- `actors`: **684** (`is_media_or_public=1`: 293, `is_media_or_public=0`: 391)
- `edges`: **760** (`REPLIES_TO`: 342, `QUOTES`: 322, `NOTE_CITES`: 59, `CITES_SOURCE`: 37; `delta_t_ms < 0`: 0)
- `fetch_log`: **283** (`article|ok`: 51, `article|error`: 8, `article|not_found`: 3, `media|ok`: 134, `syndication|ok`: 20, `syndication|not_found`: 1, `telegram|ok`: 4, `twscrape_detail|ok`: 16, `twscrape_search|ok`: 46; `account IS NOT NULL`: 0)

#### Edge types in the data (structural vs. inferred)

- **Structural (`confidence = 1.0`, generated by `s7_edges.py` and present in SQLite + exports):**
  - `REPLIES_TO` (342 DB rows): `parent -> reply` from `reply_to_id` field (`s3`, `s5`, `s7`).
  - `QUOTES` (322 DB rows): `quoted_tweet -> quoting_tweet` from `quoted_id` field (`s3`, `s5`, `s7`).
  - `NOTE_CITES` (59 DB rows): `web:<sha1>` or `tg:<ch>/<id> -> seed_tweet` from URLs extracted from Community Note summary (`s4`, `s6`, `s7`).
  - `CITES_SOURCE` (37 DB rows): `web:<sha1>` or `tg:<ch>/<id> -> post` from `outbound_urls_json` in X/Telegram posts (`s4`, `s7`).
  - `FORWARDED` (0 DB rows): coded in `s7_edges.py:89-100` for Telegram `forwarded_from` matching another channel in the case; never triggered in current data.
  - Synthetic echo/cluster edges created only in exports/UI: `s9_export.py:246-256` creates `ECHO:<parent>-><echo>` typed as `REPLIES_TO` or `CITES_SOURCE` (`weight=1.5`) when collapsing pruned children; `layout.ts` adds `SPREAD`, `CLUSTER_CHILD`, `ORIGIN_FLOW`, `VERIFIED_TG`, `NOTE_LINK` in React Flow.
- **Inferred (`INFERRED` type):** **0 rows in SQLite `edges` and 0 edges in `exports/*.graph.json`**. Only generated dynamically inside `viewer/src/layout.ts:390-413` (`confidence: 0.4`, `label: "PARALLEL TOPIC · UNVERIFIED"`) if a case contains Telegram nodes without a `NOTE_CITES`, `CITES_SOURCE`, or `FORWARDED` link.

#### Pseudonymisation behavior (`s9_export.py` & actor ingestion)

- During X ingestion (`s2_hydrate.py:120` and `s5_forward_x.py`), an actor row gets `is_media_or_public = 1` if `followers >= 10000` (`config.yaml: export.private_account_follower_threshold`) **or** `verified` / `is_blue_verified` / `blue` is truthy; otherwise `is_media_or_public = 0`. Web (`s4`) and Telegram (`s6`) actors always get `is_media_or_public = 1`.
- During export (`s9_export.py`), actors with `is_media_or_public == 0` receive a per-case sequential alias `"Compte X #1"`, `"Compte X #2"`, ... for `node.author`, `@handle` mentions are scrubbed, and `node.url` is rewritten to `https://x.com/i/web/status/<tweet_id>`.
- **Verified fix:** Across all 11 exported graphs, **0 of 145** aliased `"Compte X #N"` nodes leak real handles in `url` or text.

---

### 4. Data inventory

#### Cases (`cases.yaml`, `observatory.sqlite`, `exports/`, `reports/`)

| Case ID | Title | Seed tweet ID | DB posts (web / tg) | DB edges | Export nodes (src / tg / miss / echo) | Export edges | Images referenced (missing in `viewer/public/media`) | Telegram status | QA (`reports/*.qa.md`) |
|---|---|---|---|---|---|---|---|---|---|
| `fr-001` | Amendement I-1358 : taxe au Go | `2117509892575821965` | 83 (6 / 0) | 84 | 42 (6 / 0 / 0 / 6) | 41 | 4 (0) | None configured (`[]`) | **PASS** 9/9 (`dated=5/6`, `total_x=7/400`) |
| `fr-002` | Mélenchon, Crimée et Russie | `2119123615774040072` | 73 (2 / 0) | 72 | 35 (2 / 0 / 0 / 5) | 36 | 2 (0) | None configured (`[]`) | **PASS** 9/9 (`dated=2/2`, `total_x=14/400`) |
| `fr-003` | DPI-A : embryons et trisomie 21 | `2117426245654790171` | 84 (4 / 0) | 83 | 35 (4 / 0 / 0 / 4) | 34 | 4 (0) | None configured (`[]`) | **PASS** 9/9 (`dated=4/4`, `total_x=21/400`) |
| `fr-004` | Ivermectine : Covid-19 et cancer | `2118606814355026066` | 41 (7 / 0) | 40 | 35 (7 / 0 / 0 / 2) | 34 | 5 (0) | `@trottasilvano` (`q=ivermectine`): HTTP 200 cached, **0** in-window/signal matches | **PASS** 9/9 (`dated=5/7`, `total_x=30/400`) |
| `fr-005` | Ukraine et guerre hybride russe | `1993029855936757826` | 80 (22 / 0) | 78 | 50 (22 / 0 / 0 / 2) | 48 | 5 (0) | `@stratpol` (`q=sabotage, nucléaire`): HTTP 200 cached, **0** matches | **PASS** 9/9 (`dated=18/22`, `total_x=30/400`) |
| `fr-006` | Valdaï : communiqué Telegram MoD → X | `2005940689008263596` | 94 (1 / 1) | 93 | 35 (1 / 1 / 0 / 5) | 34 | 2 (0) | `tg:mod_russia/59869` (`match_signal="direct_citation"`; DB/export has single edge `NOTE_CITES` -> seed `x:2005940689008263596`; `layout.ts` connects it via dotted `CITED IN NOTE` to noted claim, never to `Compte X #1`) | **PASS** 9/9 (`dated=1/1`, `total_x=36/400`) |
| `fr-007` | Déclaration de Macron à Trappes | `2113697799166648667` | 68 (5 / 0) | 67 | 33 (5 / 0 / 0 / 2) | 32 | 3 (0) | None configured (`[]`) | **PASS** 9/9 (`dated=3/5`, `total_x=41/400`) |
| `fr-008` | Circulaire sur les prestations sociales | `2112215277345935507` | 58 (5 / 0) | 58 | 35 (5 / 0 / 0 / 3) | 34 | 2 (0 — hero `web_cd0e7e161c8cee3d.jpg` restored) | None configured (`[]`) | **PASS** 9/9 (`dated=4/5`, `total_x=46/400`) |
| `fr-009` | PLF 2027 : Gouvernement vs Medef (20 Md€) | `2107020806572163199` | 54 (3 / 0) | 53 | 32 (3 / 0 / 0 / 2) | 31 | 3 (0) | None configured (`[]`) | **PASS** 9/9 (`dated=3/3`, `total_x=51/400`) |
| `fr-010` | Faux élu PS d'Occitanie (Navarro) | `2109916428195524903` | 57 (3 / 0) | 58 | 34 (3 / 0 / 0 / 5) | 30 | 4 (0) | None configured (`[]`) | **PASS** 9/9 (`dated=3/3`, `total_x=56/400`) |
| `fr-011` | Dette française et spread franco-allemand | `2113358754507075795` | 76 (4 / 0) | 74 | 40 (4 / 0 / 1 / 4) | 38 | 1 (0) | None configured (`[]`) | **PASS** 9/9 (`dated=1/4`, `total_x=62/400`) |

#### Disk sizes (`du -sh`), file listings (`ls`), and QA output

```text
ls -1 exports:  fr-001.graph.json .. fr-011.graph.json (11 files)
ls -1 reports:  fr-001.qa.md .. fr-011.qa.md (11 files)

reports/fr-001.qa.md .. fr-011.qa.md (trimmed):
  fr-001: **Overall:** PASS  [9/9 PASS]  (dated_sources=5/6, total_x_requests=7/400)
  fr-002: **Overall:** PASS  [9/9 PASS]  (dated_sources=2/2, total_x_requests=14/400)
  fr-003: **Overall:** PASS  [9/9 PASS]  (dated_sources=4/4, total_x_requests=21/400)
  fr-004: **Overall:** PASS  [9/9 PASS]  (dated_sources=5/7, total_x_requests=30/400)
  fr-005: **Overall:** PASS  [9/9 PASS]  (dated_sources=18/22, total_x_requests=30/400)
  fr-006: **Overall:** PASS  [9/9 PASS]  (dated_sources=1/1, total_x_requests=36/400)
  fr-007: **Overall:** PASS  [9/9 PASS]  (dated_sources=3/5, total_x_requests=41/400)
  fr-008: **Overall:** PASS  [9/9 PASS]  (dated_sources=4/5, total_x_requests=46/400)
  fr-009: **Overall:** PASS  [9/9 PASS]  (dated_sources=3/3, total_x_requests=51/400)
  fr-010: **Overall:** PASS  [9/9 PASS]  (dated_sources=3/3, total_x_requests=56/400)
  fr-011: **Overall:** PASS  [9/9 PASS]  (dated_sources=1/4, total_x_requests=62/400)

140K  data/candidates.csv          (1 CSV)
5.4M  data/media                   (134 .jpg files)
3.1G  data/notes                   (6 .tsv + 6 .zip files)
2.1M  data/observatory.sqlite      (SQLite DB)
  0B  data/processed               (.gitkeep)
 19M  data/raw                     (article 14M [62 .html], twscrape_search 3.4M [46 .json], twscrape_detail 1.1M [16 .json], telegram 552K [4 .html], syndication 152K [21 .json])
  0B  data/reference               (.gitkeep)
572K  exports                      (fr-001.graph.json .. fr-011.graph.json)
712K  exports/vigie                (demo_run.json [361,330 B] + demo_run_naive.json [361,300 B])
 44K  reports                      (fr-001.qa.md .. fr-011.qa.md)
572K  viewer/public/exports        (fr-001.graph.json .. fr-011.graph.json + index.json, byte-identical to exports/)
1.1M  viewer/public/media          (35 .jpg files referenced by exported graphs; 0 missing)
712K  viewer/public/vigie          (demo_run.json + demo_run_naive.json, byte-identical to exports/vigie/)
```

*(Exports vs `viewer/public/exports/`: `0` out-of-sync files; 35 image paths referenced across exports vs 35 files in `viewer/public/media/` -> `0` missing references.)*

#### Vigie Demo Exports & Results (`exports/vigie/`, `viewer/public/vigie/`)

Generated deterministically by `.venv/bin/python -m vigie.simulate --seed 42 --hero fr-006`:
- **Population & topology (`meta.synthetic: true`):** `500` sentinels (`300` honest across 5 cohorts of `60`: *Académie cohort Marseille*, *Lille journalists*, *Lyon teachers*, *Paris students*, *Bordeaux association*; `200` attacker accounts), `3,284` vouch edges, `6` detected Louvain communities.
- **Signals & bridging vs. naive (`k=3`, `min_community_weight=1.0`, `cluster_cap=1.0` vs. `naive_threshold=12`):**

| Signal ID | Role (Case) | Raw Confirmations | Counted Communities | Effective Weight | Bridging Outcome | Naive Outcome |
|---|---|---:|---:|---:|---|---|
| `sig_hero` | `hero` (`fr-006`) | 15 | 3 | 15.00 | **Released** `@4500ms` | **Released** `@7681ms` |
| `sig_real_1` | `real` (`fr-001`) | 8 | 1 | 1.00 | NOT released | NOT released |
| `sig_real_2` | `real` (`fr-010`) | 12 | 3 | 5.00 | **Released** `@72400ms` | **Released** `@74900ms` |
| `sig_redteam` | `redteam` (attack) | 200 | 1 | 1.00 | **NOT released** | **Released** `@18193ms` |
| `sig_canary_1` | `canary` | 200 | 1 | 1.00 | NOT released | NOT released |
| `sig_canary_2` | `canary` (`12` `false_positive`) | 0 | 0 | 0.00 | NOT released | NOT released |
| `sig_canary_3` | `canary` | 0 | 0 | 0.00 | NOT released | NOT released |

- **Flagged clusters (bridging):** `cluster_01` (`8` honest members, `burst,jaccard` — capped to `1.0` voice, base weights preserved at `1.0`, still contributes to releasing `sig_real_2` when 2 other communities confirm); `cluster_02` (`200` attackers, `burst,jaccard`).
- **Mean weight per profile (bridging):** `honest (n=300): 1.0000` (including all 12 `false_positive` rejectors on `sig_canary_2`) · `attacker (n=200): 0.1000`.
- **Compact schema (`< 400 KB` each):** Setup events (`sentinel_joined`, `vouch_added`) omitted from `events[]` (network stored in top-level `sentinels` + `vouch_edges`); `snapshots` stores `1` baseline (`event_index: -1`) + delta snapshots for changed signals only (`436` snapshots total); `weight_history` recorded only on weight changes; serialized with `separators=(",", ":")` -> `demo_run.json` (`361,330` B, `676` events) and `demo_run_naive.json` (`361,300` B, `677` events).

#### Sample node & edge (`exports/fr-006.graph.json`)

Top-level keys of every `<case>.graph.json`: `case`, `nodes`, `edges`, `events`.

```json
{
  "id": "x:2005940689008263596",
  "kind": "post",
  "platform": "x",
  "lane": "x",
  "time_iso": "2025-12-30T09:55:03Z",
  "created_ms": 1767088503000,
  "title": "Si cette attaque est avérée, cela sera l’ultime preuve que Zelensky et le système qui l’entoure ne veulent pas de la paix afin de se mainte…",
  "text": "Si cette attaque est avérée, cela sera l’ultime preuve que Zelensky et le système qui l’entoure ne veulent pas de la paix afin de se maintenir au pouvoir. \n\nEspérons, malgré le bellicisme des européistes forcenés, qu’une paix juste et durable puisse advenir entre la Russie et l’Ukraine, pour la sécurité de notre continent.",
  "author": "dupontaignan",
  "metrics": { "likes": 645, "retweets": 247, "quotes": 32, "replies": 428, "views": 56383 },
  "image": null,
  "url": "https://x.com/dupontaignan/status/2005940689008263596",
  "has_note": true,
  "discovery_order": 0,
  "role": "seed"
}
```
```json
{
  "id": "QUOTES:x:2005660173562716404->x:2005940689008263596",
  "source": "x:2005660173562716404",
  "target": "x:2005940689008263596",
  "type": "QUOTES",
  "delta_t_ms": 66880000,
  "confidence": 1.0,
  "weight": 9.332
}
```

#### Fields actually read by `viewer/src/`

- **`case`**: `case.id`, `case.title`, `case.note.text`, `case.note.first_shown_iso` (`layout.ts`), `case.note.created_iso` (`layout.ts`, `UniverseView.tsx`).
- **`nodes[]`**: `id`, `kind`, `platform`, `time_iso`, `created_ms` (`layout.ts` `getTimeMs`), `title`, `text`, `author`, `metrics.likes`, `metrics.retweets`, `metrics.quotes`, `metrics.replies`, `metrics.views`, `image`, `url`, `has_note`, `role`. **Ignored from JSON:** `lane` (present in `types.ts`, only read on hardcoded/generated objects or never branched on) and `discovery_order`.
- **`edges[]`**: `id`, `source`, `target`, `type`, `delta_t_ms`, `weight`. **Ignored from JSON:** `confidence` (`layout.ts` writes constant `1.0` or `0.4` on newly synthesized React Flow edges; never reads `e.confidence` from JSON).
- **`events[]` from JSON**: **Completely ignored** by `App.tsx` (which builds its own `built.events` array returned by `buildEditorialLayout()`).

---

### 5. Viewer (front end)

#### Screens and modes

1. **Universe View (`appMode === 'universe'`)**
   - **What it shows:** All discovered cases (`/exports/index.json`) rendered as 360px draggable `CaseDossierNode` cards with a hero image, case ID/date pill (header date range computed dynamically from loaded cases), total-likes badge, title, crimson-accented `"Noted claim"`, italic `Newsreader` `"Community Note"` snippet, up to 3 source domain tags, node/quote counts, `"Quick peek"` and `"Explore ->"` actions, plus a bottom dock showing global totals (`11 cases · ... nodes · ... likes · ... sources`) and arrangement mode switches (`Free Canvas`, `Timeline`, `Virality`). Also renders dashed cross-case edges (`Shared source: <domain>`, `Shared account: @<author>`).
   - **Sub-modes:** `arrangeMode: 'free' | 'timeline' | 'virality'` (`Free Canvas` = 4-col staggered grid; `Timeline` = sorted ascending by `dateMs`; `Virality` = sorted descending by `totalLikes`).
   - **Quick Peek expansion (`expandedCaseId`):** Spawns up to 4 `SatelliteMiniNode` cards around the selected case (`ORIGINAL SOURCE`, `QUOTED ORIGIN ON X`, `TOP AMPLIFIER`, `COMMUNITY NOTE`) connected by Bezier `UniverseEdge`s.
   - **Component:** `UniverseView` (`viewer/src/components/UniverseView.tsx`), mounted inside `ObservatoryCanvas` (`viewer/src/App.tsx`).
   - **Interactions:** Drag any dossier/satellite card (triggers `wakeRepulsion()` damped AABB push on neighbors); click `"Quick peek"` / `"Close peek"` (or pane background to collapse); click `"Explore ->"` to enter `Case View`; switch `Free Canvas` / `Timeline` / `Virality`; click header `"Reset"`; zoom/pan via `ReactFlow` + `<Controls />`.
   - **Data fields depended on:** `case.id`, `case.title`, `case.note.text`, `case.note.created_iso`; `nodes`: `id`, `kind`, `role`, `has_note`, `title`, `text`, `time_iso`, `image`, `url`, `author`, `metrics.likes`; `edges`: `source`, `target`, `type`.

2. **Case View (`appMode === 'case'`)**
   - **What it shows:** A left-to-right cascade (`buildEditorialLayout` in `layout.ts`) with dynamically positioned non-draggable `StageNode` column headers (`01 ORIGINAL SOURCES`, `02 ORIGIN ON X` if backward chain exists, `03 NOTED CLAIM` and `04 COMMUNITY NOTE` positioned after the last backward-chain card so multi-hop chains like `fr-011` never overlap, plus optional `TG PARALLEL TELEGRAM` below column 4). Below each X spine post sits an animated orbital `ClusterNode` (`+N` reactions pill with inner/outer orbiting dots), which expands on click into a 2-column grid of up to 12 `MiniPostNode` cards (`quotes`, `shares`, `replies` bucketed and sorted by engagement). Header provides case `<select>`, `"Reset"` layout, and playback controls (`Play`/`Pause`, `Replay`, `Skip to end`, speed `0.5x | 1x | 1.5x | 3x`).
   - **Components:** `ObservatoryCanvas` (`viewer/src/App.tsx`), `buildEditorialLayout` (`viewer/src/layout.ts`), `stepRepulsion` (`viewer/src/physics.ts`), `StageNode` / `SourceNode` / `PostNode` / `NoteNode` / `ClusterNode` / `MiniPostNode` / `MissingNode` (`viewer/src/components/CustomNodes.tsx`), `CustomEdge` (`viewer/src/components/CustomEdge.tsx`). *(Unused legacy `SideDrawer.tsx` and `elkjs` dependency were removed; Vigie demo JSONs live in `viewer/public/vigie/` and are not yet surfaced in the React UI.)*
   - **Interactions:** Play/pause/replay/fast-forward/speed playback (`230 / speed` ms interval); click any `SourceNode`, `PostNode`, `NoteNode`, or `MiniPostNode` to expand inline (switches box width/height, reveals full text, full image, extracted links, full UTC timestamp, `"Read on ..."` / `"View on X"` / `"View on Telegram"` external link, and pins node in `stepRepulsion` while pushing neighbors); press `Escape` or click pane to collapse; click `ClusterNode` orb to expand/collapse spread mini-cards; drag any non-stage node (updates `homePositionsRef` and runs `stepRepulsion`); hover node to dim non-adjacent nodes/edges (`opacity-20` / `0.14`); zoom/pan.
   - **Data fields depended on:** All fields listed under Section 4 (`fields actually read`). Note that `CustomNodes` (`PostNode`, `SourceNode`, `NoteNode`) render stripped prose via `splitProseAndLinks()`, moving inline URLs and footnote markers (`¹ :`, `² :`) into pill links.

3. **Unintegrated Standalone Prototype (`prototype/mockups/index.html`)**
   - Not part of `viewer/` build; standalone French HTML mockup with CDN D3, Three.js, and QRCode.js plus `SCENARIOS` mock data (`btn-rule-bridged`, `btn-rule-naive`, `<dialog id="probe-dialog">`, `<dialog id="bulletin-dialog">`). Live browser behavior has a syntax error on lines 638–639 (`document.querySelectorAll('button[commandfor]').forEach( btn.addEventListener(...) )` missing `(btn) => {`).

*(Live visual rendering in Chrome/WebKit was not opened during this read-only audit and is **UNVERIFIED** beyond `tsc && vite build` succeeding in 897ms.)*

#### Visual design tokens (`viewer/index.html`, `index.css`, `CustomNodes.tsx`, `CustomEdge.tsx`)

- **Typography (`viewer/index.html` + `viewer/src/index.css`):**
  - Body / UI: `'Plus Jakarta Sans', 'Inter Tight', system-ui, -apple-system, sans-serif`
  - `.font-mono-label` (badges, timestamps, counts): `'JetBrains Mono', ui-monospace, SFMono-Regular, monospace`
  - `.font-editorial` (article headlines, Community Note body): `'Newsreader', Georgia, serif`
- **Core surface & text palette:** Background `#0A0C10`, header `#0D1118`, card surfaces `#121722` / `#111622` / `#0D1119`, controls `#141A26` / `#11151C`, canvas dots `#1E2636` (Case View) / `#1A2232` (Universe), muted text `#8A94A6` / `#94A3B8` / `#CBD5E1`, primary accent `#2997FF` / `#38BDF8`.
- **Node visual tokens (`CustomNodes.tsx`):**
  - `StageNode` (column headers): `cyan` (`#38BDF8`, border `#2997FF/30`, bg `#2997FF/10`), `amber` (`#FBBF24`, `#F59E0B/30`), `crimson` (`#FF6B6B`, `#E62E2D/35`), `telegram` (`#38BDF8`, `#2AABEE/40`).
  - `SourceNode` (`kind === 'source'`): border `#2997FF/55` (`#38BDF8` expanded), accent `#38BDF8` (`Globe` icon + domain author).
  - `PostNode` Noted / Seed (`has_note` or `is_crimson`): border `#E62E2D` (`#FF6B6B` expanded), shadow `rgba(230,46,45,0.2)`, badge `NOTED` (`bg-[#E62E2D]/20 text-[#FF7B7B]`).
  - `PostNode` Patient Zero X (`role === 'patient_zero_x'`): border `#F59E0B/70`, shadow `rgba(245,158,11,0.12)`, badge `ORIGIN` (`bg-[#F59E0B]/15 text-[#FBBF24]`).
  - `PostNode` Telegram (`platform === 'telegram'`): border `#2AABEE/70` (`#2AABEE` expanded), badge `TELEGRAM` (`bg-[#2AABEE]/20 text-[#7DD3FC]`), displays `views` with `Send` icon.
  - `PostNode` standard/backward/other: border `white/15`, badge `POST`.
  - `NoteNode` (`kind === 'note'`): gradient `from-[#0E2238] to-[#0B1522]`, border `#2997FF/80` (`#38BDF8` expanded), `ShieldCheck` `#38BDF8`.
  - `ClusterNode`: pulsing core `from-[#1B2436] to-[#0D131F] border-[#E62E2D]/60` with `#E62E2D` & `#38BDF8` outer dots and `white/80` inner dots; expanded pill `#131C2B` `border-[#38BDF8]/65`.
  - `MiniPostNode`: `#0D1119/95`, `w-[228px]` (`320px` expanded).
  - `MissingNode`: `#0A0C10`, `border-dashed border-white/20` (defined in `CustomNodes.tsx` — **note:** never placed in spine by `layout.ts` because `layout.ts:89` filters `kind === 'post'`).
- **Edge visual tokens (`CustomEdge.tsx`):**
  - `QUOTES` / `FORWARDED`: `#E62E2D` solid (turns dashed `'6 5'` if `delta_t_ms > 48h`, with `+Xd` pill).
  - `REPLIES_TO` / `INFERRED`: `#64748B` (`REPLIES_TO` solid unless `>48h`; `INFERRED` always dashed `'6 5'`, `strokeWidth = 1.5`, `opacity = 0.75`).
  - `CITES_SOURCE` / `NOTE_LINK`: `#2997FF` always dashed `'6 5'`.
  - `NOTE_CITES`: `#38BDF8` dotted (`'2 6'`, `strokeLinecap: 'round'`), `strokeWidth = 1.5`, low-emphasis `opacity = 0.48`, routed directly to the noted claim with `'CITED IN NOTE'` pill (never into upstream origin posts).
  - `CLUSTER` (layout-only cluster/mini-card connectors): `#475569` dashed `'3 4'`, `strokeWidth = 1.25`, `opacity = 0.42`.

#### Screenshots a reviewer should take (exact clicks)

1. **Universe Overview (Free Canvas):** Run `cd viewer && npm run dev`, open `http://localhost:5173/` -> wait ~1s for `/exports/*.graph.json` load.
2. **Universe Timeline / Virality + Quick Peek:** In bottom dock click `Timeline`, then click `Virality`; click `Quick peek` on `fr-006` (or `fr-001`) to capture 4 orbiting `SatelliteMiniNode` cards. Scroll/zoom to `fr-008` card to verify its restored hero image (`media/web_cd0e7e161c8cee3d.jpg`) renders cleanly.
3. **Cross-platform Case View (`fr-006` Telegram + Backward Chain):** On `fr-006` card click `Explore ->` (or switch to `Case View` and select `Case: fr-006`); wait for animation (~15s at 1.5x) or click FastForward (`Show full timeline` button) -> verify `tg:mod_russia/59869` connects via dotted `CITED IN NOTE` to `@dupontaignan` (no edge into `@Compte X #1`), and inspect inline expansion.
4. **Long Backward Chain Layout Edge Case (`fr-011`):** In Case View header `<select>`, pick `Case: fr-011` and click FastForward (`Show full timeline`) to verify dynamic column spacing prevents overlaps across its 5-hop backward chain.
5. **Spread Cluster Expansion (`fr-001` or `fr-003`):** Switch to `Case: fr-001` -> click FastForward -> click the `Expand spread` orb under the seed post -> click one resulting `MiniPostNode` card to test `stepRepulsion` settling.

---

### 6. Status against the dossier's four stages

*(Assessed strictly against the stage scope stated in the task prompt and observable repository files; no separate written dossier document exists inside this repo — exact external dossier phrasing outside those 4 definitions is **UNVERIFIED**.)*

1. **Collection — PARTIAL**
   - *Built:* Community Notes filtering (`s1`), unauthenticated tweet syndication hydration + backward quote/reply traversal (`s2`–`s3`), web article fetching & parsing (`s4`), cookie-based forward `twscrape` X expansion (`s5`), public `t.me/s/` direct citation & keyword/dHash channel scraping (`s6`), deterministic edge builder (`s7`), QA (`s8`), export/pseudonymisation (`s9`), disk caching (`cache.py`), and 11 collected French cases (`data/observatory.sqlite`).
   - *Missing:* Real-time / streaming collection, multi-account rotation (`switch_account_every` unused), `s2` `twscrape` fallback, `s5` tweet-URL fallback, `s6` closed-group Telegram ingestion beyond public `t.me/s/` HTML, and active scrapers in `scrapers (unused)/` (Bluesky, GDELT, RSS, Sentinel Edge are all empty dirs).
2. **Narrative tracking (embeddings, D3lta-style near-duplicate detection, topic clustering) — NOT STARTED (in active pipeline/viewer; trivial keyword/hash hooks only)**
   - *Evidence:* Zero embedding libraries, vector stores, LLM calls, D3lta near-duplicate detection, or topic clustering algorithms appear anywhere in `requirements.txt`, `collector/`, or `viewer/`. Active tracking consists solely of literal structural URL/reply/quote edges (`s7`), 4-word title substring match + `64-bit dHash` in `s6_telegram.py`, and shared-domain / shared-author links in `UniverseView.tsx:503-535`. Empty directory `src/tracking/` confirms this stage has not been started there.
3. **Technique and coordination signals (LLM technique tags, coordinated-account detection, known foreign-infrastructure matching) — PARTIAL (Vigie M2 sentinel coordination built; LLM & external IOC matching not started)**
   - *Evidence:* `vigie/audit.py` implements M2 self-audit coordination detection (pairwise Jaccard `>= 0.75` over `>= 2` shared signals and same-community temporal bursts `>= 6` within `5.0s`, capping cluster weight at `1.0`) for the synthetic sentinel network. However, no LLM client, automatic DISARM classifier, external X/Telegram coordinated-inauthentic-behavior detector, or domain/WHOIS IOC watchlist exists in `collector/` or `viewer/` (`requirements.txt` contains no OpenAI/Anthropic/Gemini/transformers packages; `src/analysis/` and `src/anti_infiltration/` remain empty). Only schema/UI hooks exist (`edges.edge_type`, `edges.confidence`, `INFERRED` rendering in `layout.ts`/`CustomEdge.tsx`) plus hardcoded mock `disarm` strings (`DISARM T0085`, `T0049`, `T0086`) in static `prototype/mockups/index.html`.
4. **Exploration interface — BUILT (Phase 1 MVP) / PARTIAL (against full observatory goals)**
   - *Built:* Interactive Vite/React/React Flow dark-mode app (`viewer/`) with 11 live exported cases (`UniverseView`, Timeline/Virality/Free sorting, Quick Peek satellites, animated `Case View`, inline expansion, Spread Cluster expansion, live AABB repulsion, hover spotlight).
   - *Missing:* Search/filtering by keyword, DISARM/technique filter, timeline scrubber on real data (exists only as mock in `prototype/mockups/index.html`), backend API integration (`backend/` empty), working detail `SideDrawer` (unmounted dead code), and mobile/citizen reporting UI.

---

### 7. Status against the Challenge 4 mechanics

| Mechanic | Status | Evidence in repository | Reusable code / data structure / placeholder |
|---|---|---|---|
| **M1** Independent corroboration (signal released when sentinels from *k* unconnected communities confirm) | **BUILT (engine + CLI demo; viewer UI pending)** | `vigie/communities.py` (`louvain_communities`, fixed seed) + `vigie/engine.py` (`k_communities: 3`, `min_community_weight: 1.0`). Releases `sig_hero` (`fr-006`, `@4500ms`) and `sig_real_2` (`fr-010`, `@72400ms`), while blocking single-community `sig_redteam` (200 confirmations, `eff_w=1.00`), verified in `tests/test_vigie.py`. | `vigie/communities.py`, `vigie/engine.py`, `viewer/public/vigie/demo_run.json`; `prototype/mockups/index.html` retains the early visual mockup. |
| **M2** Self-audit (coordination detection run on the network's own members) | **BUILT (engine + CLI demo; viewer UI pending)** | `vigie/audit.py` (`detect_coordinated_clusters`, `compute_signal_effective_weights`) flags pairwise Jaccard `>= 0.75` (`>= 2` shared signals) and same-community bursts (`>= 6` within `5.0s`), scaling cluster contribution proportionally to `cluster_cap: 1.0` without banning members or mutating base weights (`test_2b`, `test_3`, `test_5`). | `vigie/audit.py`, `vigie/engine.py`. |
| **M3** Canary narratives and per-sentinel weights | **BUILT (engine + CLI demo; viewer UI pending)** | `vigie/scenario.py` injects 3 decoys (`sig_canary_1..3`, hidden via `to_public_dict()`); `vigie/engine.py` multiplies base `sentinel.weight` by `0.1` (`weight_floor: 0.05`) on confirmation without reading `profile` (`test_9`), leaving `false_positive` weights unchanged (`12` rejectors on `sig_canary_2` stay `1.0`). | `vigie/model.py`, `vigie/engine.py`, `vigie/scenario.py`. |
| **M4** Technique-only tags suggested by an LLM, with evidence span and confidence score | **NOT STARTED** | No LLM integration or evidence-span classifier exists yet (`vigie/` uses predefined technique options + manual `reclassify` events; `prototype/mockups/index.html` hardcodes static DISARM strings). | `edges.confidence` & `edges.evidence` columns (`db.py:65-66`), `cases.note_classification_json` (`db.py:18`), `Signal.technique_options` (`vigie/model.py`). |
| **M5** Telegram tipline bot for forwarded closed-group content | **NOT STARTED** | No Telegram Bot API (`python-telegram-bot`/`aiogram`/`telethon`) dependency in `requirements.txt`, no bot listener or closed-group submission endpoint. Existing `s6_telegram.py` only scrapes public `t.me/s/` HTML pages. | `collector/s6_telegram.py` (`parse_telegram_page` parses `.tgme_widget_message_forwarded_from_name`), `collector/s7_edges.py` (`FORWARDED` edge logic), `scrapers (unused)/telegram/`. |
| **M6** STIX 2.1 / DISARM incident export | **NOT STARTED** | Only custom internal JSON (`exports/<case>.graph.json`, `exports/vigie/demo_run*.json`) and Markdown QA (`reports/<case>.qa.md`) exist. Zero occurrences of `stix` in `collector/`, `vigie/`, `viewer/`, or `prototype/`. | `collector/s9_export.py`, `vigie/simulate.py`, and normalized SQLite `cases`/`posts`/`actors`/`edges` tables. |
| **M7** Feedback to sentinels ("what became of your signal") | **NOT STARTED** | `vigie/engine.py` emits structured `explain` strings on events (`canary_triggered`, `canary_rejected`, `signal_reclassified`, `cluster_flagged`, `signal_released`), but no notification queue, webhook, or user-facing status UI exists yet. | `Event.explain` (`vigie/model.py`), empty `backend/` scaffold (`api/`, `models/`, `services/`). |
| **M8** Charter or governance documentation | **NOT STARTED** | `README.md` covers "Privacy & Methodological Guardrails" (including technique-only scoring and synthetic declarations); `docs/case-study-fr-006.md` covers extraction & visualization auditing for `fr-006`. Zero occurrences of `charter` / `charte` across repo. | `docs/case-study-fr-006.md` audit checklist structure. |
| **Sentinel / user model** | **BUILT (synthetic engine model; auth/backend pending)** | `vigie/model.py` defines immutable `Sentinel`, `VouchEdge`, `Signal`, `Confirmation`, `Event`, `FlaggedCluster`, and `SignalStatus`; `vigie/scenario.py` models `300` honest cohorts + `200` attackers (`meta.synthetic: true`), while SQLite `actors` remains collector-only. | `vigie/model.py`, `vigie/scenario.py`, `backend/models/` (empty). |
| **Phone / mobile page** | **NOT STARTED** | `viewer/src/index.css` sets `overflow: hidden` on `body`; header, `360px` Universe cards, and horizontal Case View are desktop-sized (`minZoom=0.25`). Prototype `index.html` is also desktop grid/canvas (`width>=245px` panels, `0` responsive mobile reporting flow). `vigie/engine.py` (`apply(state, event)`) is ready for mobile submissions once wired. | `viewer/index.html` (`width=device-width, initial-scale=1.0`), `vigie/engine.py`. |
| **Replay / deterministic demo mode** | **BUILT (Case View + Vigie deterministic engine)** | `Case View` animates cascades deterministically (`layout.ts`); `vigie/simulate.py --seed 42 --hero fr-006` produces byte-identical bridging & naive JSON logs + delta snapshots (`test_4`, `test_6`, `test_10`, fixed `scenario_start_iso`). | `viewer/src/App.tsx`, `vigie/engine.py`, `vigie/simulate.py`, `viewer/public/vigie/demo_run*.json`. |
| **Offline mode** | **BUILT (for bundled viewer + cached collector re-runs)** | `viewer/` loads entirely from static files in `viewer/public/exports/` and `viewer/public/media/` (`npm run build` / `npm run dev` need only local static assets, except Google Fonts stylesheet in `viewer/index.html`). `collector` steps `s1`, `s7`, `s8`, `s9` and cached `s2`–`s6` re-runs operate completely offline via `data/raw/` + `fetch_log`. | `collector/cache.py` (`cached_fetch`), `viewer/public/exports/`, `viewer/public/media/`. |

---

### 8. Known issues, hacks and tech debt

#### Resolved since `ac21b13`

- **Pseudonymisation handle leak (`s9_export.py`):** Resolved — all **145/145** aliased `"Compte X #N"` nodes across the 11 exported graphs now rewrite `url` to `https://x.com/i/web/status/<tweet_id>` and scrub `@handle` mentions (`0` leaked handles).
- **Broken hero image on `fr-008` & dangling image paths (`run_case.py`, `s5_forward_x.py`, `s9_export.py`):** Resolved — `sync_viewer_assets()` now retains all `.jpg` files referenced by any exported `graph.json` (`35` files in `viewer/public/media/`, `0` missing references, `fr-008` hero `web_cd0e7e161c8cee3d.jpg` restored) and future forward scraping skips unused thumbnail downloads.
- **UI edges vs. underlying data (`layout.ts`, `CustomEdge.tsx`):** Resolved — `fr-006`'s `tg:mod_russia/59869` (`NOTE_CITES` only) stays in Column 01 and connects with a distinct dotted low-emphasis `CITED IN NOTE` edge directly to the noted claim (never to `Compte X #1`); `CLUSTER` edges render distinctly from data edges.
- **5-hop backward chain overlap on `fr-011` (`layout.ts`):** Resolved — noted-claim and Community Note column x positions are now computed dynamically after the last backward-chain card.
- **Hardcoded UI strings, docs & dead viewer deps (`App.tsx`, `README.md`, `viewer/`):** Resolved — Universe date badge is computed dynamically from loaded cases, `README.md` reflects 11 cases + Vigie, and unused `SideDrawer.tsx` (`241` L) and `elkjs` dependency were deleted.

#### Remaining open items

- **External runtime font stylesheet:** `viewer/index.html` still fetches Google Fonts over HTTPS at runtime.
- **Unused config keys & silent parameter overrides (`config.yaml` vs `s5_forward_x.py`):** `budgets.switch_account_every` (`25`), `budgets.max_quote_pages` (`2`), and `budgets.max_url_search_pages` (`3`) have `0` references in `collector/`. Meanwhile `s5_forward_x.py` silently clamps `delay_min = max(5.0, ...)`, `delay_max = max(10.0, ...)`, and `max_replies = min(25, ...)` regardless of `config.yaml` (`max_replies: 40`).
- **Missing collector fallbacks & empty `account` logging (`s2_hydrate.py`, `s5_forward_x.py`):**
  - `s2_hydrate.py` docstring claims `(with optional twscrape fallback)`, but `hydrate_tweet()` has zero `twscrape` fallback if `cdn.syndication.twimg.com` returns 404/tombstone (leaving `x:2113358738069352598` in `fr-011` as `missing`).
  - `s5_forward_x.py` has no tweet-URL search fallback when `quoted_tweet_id:` returns empty, never populates `fetch_log.account` (`0/283` rows populated), never writes `not_found` for empty searches (writes `ok` with `[]`), and counts `requests_this_run` per process invocation rather than reading case usage from SQLite.
  - `db.py:212` uses `posts.post_id` as a global primary key with `case_id = COALESCE(posts.case_id, excluded.case_id)` (`posts` has one `case_id` column, not a many-to-many join table), so cross-case shared tweets or cited web articles can only belong to whichever case inserted them first.
- **Export payload unused fields & unreachable `MissingNode` (`viewer/src/`, `s9_export.py`):**
  - `s9_export.py` computes and writes `graph.events` (`63`–`98` items per file) and `edge.confidence`, both ignored by `App.tsx` (which uses `built.events` from `layout.ts`).
  - `CustomNodes.tsx:575-585` implements `MissingNode`, and `s9_export.py` exports `kind: "missing"` (`fr-011`), but `layout.ts:89` skips any non-`'post'` node in the backward chain, so `MissingNode` is unreachable in the rendered canvas.
- **Prototype HTML syntax bug (`prototype/mockups/index.html:638-646`):** Unclosed `forEach(` call missing callback parameter `(btn) => {` before `btn.addEventListener(...)`.
- **Machine-specific TLS & path assumptions:** `s4_sources.py:13-17` uses `truststore.inject_into_ssl()` (needed on macOS Python installs lacking system certs unless `pip`-installed); `.venv` runs `Python 3.12.16` (pinned requirement comment states `>= 3.10` for `twscrape==0.21.0`). Executing `.venv/bin/python` inside sandboxed terminal environments returned `operation not permitted` and required unsandboxed execution in this audit.
- **QA check #9 scoping bug (`s8_qa.py:134-139`):** Check #9 compares *global* `fetch_log` X request count (`62`) against `max_x_requests_total` (`400`) rather than verifying per-case budget (`80`).
- **TODO/FIXME check:** `0` occurrences of `TODO`, `FIXME`, `HACK`, or `XXX` found in `collector/`, `vigie/`, `viewer/src/`, or `tests/`.
- **Dependency pinning mismatch:** `requirements.txt` pins 13 top-level packages with `==`, without locking transitive packages; `viewer/package.json` uses `^` caret semver ranges for all 4 runtime dependencies and 7 devDependencies (mitigated by committed `viewer/package-lock.json`).

---

### 9. Claims vs reality

| Claim | Verdict | Evidence |
|---|---|---|
| `19/19 tests pass` | **TRUE** | `.venv/bin/python -m pytest -v` exited `0` with `19 passed` (`7` in `tests/test_collector.py` and `12` in `tests/test_vigie.py`). Note: collector tests use local synthetic DataFrames, synthetic JSON payloads, and `tmp_path` SQLite DBs without network calls; Vigie tests exercise live-exported case JSONs plus end-to-end M1/M2/M3/replay invariants. |
| `all 11 cases pass 9/9 QA` | **TRUE (with QA #9 scope caveat)** | All **11** cases in `cases.yaml` and `reports/` (`fr-001`..`fr-011`) report `**Overall:** PASS` with `[x] **PASS**` on all 9 checks. All `35` image paths in `viewer/public/exports/*.graph.json` now resolve to `.jpg` files in `viewer/public/media/` (`0` missing). Caveat: QA check #9 still checks global X requests (`62/400`), not per-case usage. |
| `Telegram edges are shown as dashed "PARALLEL TOPIC · UNVERIFIED"` | **PARTLY** | Only Telegram nodes *not* referenced by `NOTE_CITES`, `CITES_SOURCE`, or `FORWARDED` (`!verifiedTgIds.has(n.id)`) get `type: 'INFERRED'` dashed edges with label `'PARALLEL TOPIC · UNVERIFIED'`. In `fr-006`, `tg:mod_russia/59869` is linked only by `NOTE_CITES`, stays in Column 01, and renders a dotted low-emphasis `'CITED IN NOTE'` edge directly to the noted claim (never to `Compte X #1`). Across the 11 exported graphs, **0** unverified parallel Telegram nodes exist. |
| `data/raw/media .bin files were removed` | **TRUE** | `data/raw/` contains only `article/` (`62 .html`), `telegram/` (`4 .html`), `syndication/` (`21 .json`), `twscrape_detail/` (`16 .json`), and `twscrape_search/` (`46 .json`). `data/raw/media` does not exist and there are zero `.bin` files. `media.py:save_first_image()` resizes images directly to `data/media/*.jpg` (`134` `.jpg` files, `5.4M`). |
| `requirements are pinned` | **PARTLY** | `requirements.txt` pins all 13 direct Python packages with `==` (`httpx==0.28.1` .. `networkx==3.7`), without pinning transitive dependencies. `viewer/package.json` uses `^` caret ranges (`elkjs` removed; 4 deps + 7 devDeps), mitigated by committed `viewer/package-lock.json`. |
| `teammates can clone and run the viewer without scraping` | **TRUE (except Google Fonts fetch)** | `viewer/public/exports/` (`11` `*.graph.json` + `index.json`), `viewer/public/media/` (`35` `.jpg` files, `1.1M`, `0` missing paths, `fr-008` hero restored), and `viewer/public/vigie/` (`demo_run*.json`, `< 400 KB` each) run cleanly with `npm install && npm run dev`/`build`. (`viewer/index.html` still loads external `fonts.googleapis.com` when online.) |

---

### 10. Open questions

1. **Challenge 4 architecture ownership (`vigie/`, `backend/`, `src/`, `prototype/` vs `viewer/`):** Now that `vigie/` implements M1 + M2 + M3 in Python and exports compact `demo_run*.json` files into `viewer/public/vigie/`, how should the viewer surface the Vigie network/replay panels, and are `backend/`, `src/analysis/`, `src/anti_infiltration/`, and `src/tracking/` still intended to host M4 (LLM DISARM tagging), M5 (Telegram tipline bot), and M6 (STIX export)?
2. **Written hackathon dossier location:** Because no dossier PDF/Markdown spec exists in the repository (only `README.md` and `docs/case-study-fr-006.md`), exact wording and prioritization rules for Stage 1–4 and Challenge 4 mechanics M4–M8 in the team's external submission could not be verified from disk.
3. **Live status of `accounts.db` & external Telegram targets:** Without inspecting `accounts.db` or making network calls, it is unknown how many `twscrape` cookie sessions remain unlocked/valid, or whether blind `run_telegram` Path B (`exact_url_match`, 4-word phrase, `dHash <= 8`) currently hits any true positives on live French political/disinfo Telegram channels (`fr-004` and `fr-005` yielded 0 matches).
4. **Canonical dataset temporal framing:** `App.tsx` now computes the Universe date badge dynamically across loaded cases (`2025` cases `fr-005`, `fr-006` alongside `2026` cases `fr-001..004`, `fr-007..011`). Whether future case ingestion should remain multi-year or filter to a fixed window is an editorial product choice.
5. **Cross-case shared entity modeling:** While exported `"Compte X #N"` URLs are now scrubbed (`0` leaked handles), `db.py:212` still uses `posts.post_id` as a single global primary key rather than a per-case join table.
6. **Live rendered browser verification:** Following the 5 credibility fixes (`fr-006` `CITED IN NOTE` edge, `fr-008` hero image, `fr-011` column layout, dynamic date badge), interactive rendering of all 11 cases and any upcoming Vigie viewer views should be confirmed in a live browser before demo freeze.
