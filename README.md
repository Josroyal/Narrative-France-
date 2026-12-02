# Narrative Observatory France — Phase 1 MVP

**Team MX7** · Artefact Adopt AI Hackathon (Grand Palais, Challenge 4)

Collects, caches, verifies, and visualizes disinformation propagation cascades in France — tracing narratives from primary press/official sources through X (Twitter), parallel public Telegram channels, and Community Notes.

---

## Quick Start — Run the Viewer (works immediately on clone)

11 verified, pseudonymised French cases (`fr-001`..`fr-011`), `35` UI-referenced thumbnails (`~1.1 MB` total, `0` missing references), and compact Vigie demo runs (`viewer/public/vigie/`, `< 400 KB` each) are bundled in `viewer/public/`:

```bash
cd viewer
npm install
npm run dev
```

Open **`http://localhost:5173/`**:
- **Universe View:** Explore all 11 cases as draggable editorial dossiers, click **Quick peek** for satellite previews, or sort by **Free Canvas / Timeline / Virality**.
- **Case View:** Watch each cascade assemble, click any card to expand it inline, drag cards with live repulsion physics, or click an orbital **Spread Cluster** to expand its quote/reply tree.

---

## Collector Pipeline (Python >= 3.10)

Raw scraping data (`data/`, `exports/`, `reports/`, `accounts.db`, `cookies*`) stays strictly local and is git-ignored.

### 1. Setup
```bash
python3.12 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python -m pytest -v   # 35 tests (7 collector + 28 Vigie)
```

### 2. Step 1 — Filter Community Notes seeds
Place X's `notes-*.tsv` and `noteStatusHistory-*.tsv` in `data/notes/` and run:
```bash
.venv/bin/python -m collector.s1_notes_seed
```
Pick cases from `data/candidates.csv` and add them to `cases.yaml`.

### 3. Steps 2–9 — Run a case (resumable, disk-cached)
```bash
# No X login needed (hydrates seed, backward chain, source articles):
.venv/bin/python -m collector.run_case --case fr-001 --until sources

# Full run (requires cookie-only throwaway accounts in accounts.db):
.venv/bin/python -m collector.run_case --case fr-001
```

Every network fetch is cached in `data/raw/` and logged in `data/observatory.sqlite` (`fetch_log`) before parsing — re-running never repeats completed X requests.

---

## Vigie Sentinel-Network Engine (`vigie/`)

A deterministic, pure-Python network scoring layer implementing Challenge 4 mechanics **M1 + M2 + M3** over real case evidence (`exports/<id>.graph.json`, with automatic fallback to `viewer/public/exports/<id>.graph.json`):

- **M1 — Independent corroboration:** Two layers. Survey clusters (`survey_clusters.py`) group sentinels by an allowlisted onboarding survey (city, age band, work, rhythm, two interests; never politics) with a deterministic k-means (`k = 8`): they say who is *different*. Louvain communities on the vouch graph (`communities.py`) and flagged coordinated clusters say who is *separate*. A signal is released only when a maximum bipartite matching pairs at least `k = 3` survey clusters with 3 distinct communities/clusters, each pair carrying `>= 1.0` weight. A flagged cluster lands its whole capped voice in the survey cluster most of its members claim, so fake diversity buys nothing. Survey answers never leave the engine; exports carry only cluster ids and labels.
- **M2 — Self-audit:** Flags lockstep coordination via pairwise Jaccard (`>= 0.75`, `>= 2` shared signals) or same-community bursts (`>= 6` confirmations within `5.0s`), capping each flagged cluster's combined contribution per signal at `cluster_cap = 1.0` without excluding members or mutating base `sentinel.weight`.
- **M3 — Decoy canaries & weights:** Mixes invisible canary signals (`is_canary`) into queues; confirming one multiplies that sentinel's base weight by `0.1` (`weight_floor = 0.05`) without ever reading ground-truth `profile`, while `false_positive` leaves weights unchanged.

### Deterministic Demo (`seed=42`, `hero=fr-006`)

```bash
.venv/bin/python -m vigie.simulate --seed 42 --hero fr-006
```

Runs `300` honest sentinels (`Académie cohort Marseille`, `Lille journalists`, `Lyon teachers`, `Paris students`, `Bordeaux association`, `60` each) + `200` coordinated attackers (`6` Louvain communities detected) and compares **bridging (`k=3`)** against **naive quorum (`naive_threshold=12`)**:

| Signal | Role / Case | Raw | Communities | Eff. Weight | Bridging (`k=3`) | Naive (`threshold=12`) |
| :--- | :--- | ---: | ---: | ---: | :--- | :--- |
| `sig_hero` | `hero` (`fr-006`) | 15 | 3 | 15.00 | **Released** `@4500ms` | **Released** `@7681ms` |
| `sig_real_1` | `real` (`fr-001`) | 8 | 1 | 1.00 | NOT released | NOT released |
| `sig_real_2` | `real` (`fr-010`) | 12 | 3 | 5.00 | **Released** `@72400ms` | **Released** `@74900ms` |
| `sig_redteam` | `redteam` (Lyon tap-water message) | 200 | 1 | 1.00 | **NOT released** | **Released** `@18193ms` |
| `sig_water_twist` | `real` (notice → message, Twisted) | 12 | 3 | 5.00 | **Released** `@78400ms` | **Released** `@80900ms` |
| `sig_canary_1` | `canary` (TER surcharge, `12` `false_positive`) | 200 | 1 | 1.00 | NOT released | NOT released |
| `sig_canary_2` | `canary` | 0 | 0 | 0.00 | NOT released | NOT released |
| `sig_canary_3` | `canary` | 0 | 0 | 0.00 | NOT released | NOT released |

- **Flagged clusters (bridging):** `cluster_01` (`8` honest members, `burst,jaccard`, base weights preserved at `1.0`), `cluster_02` (`200` attackers, `burst,jaccard`).
- **Mean weight per profile (bridging):** `honest (n=300): 1.0000` · `attacker (n=200): 0.1000`.
- **Compact outputs (synced identically to `viewer/public/vigie/`):** `exports/vigie/demo_run.json` (`391,315` B / `382.1 KiB`) and `exports/vigie/demo_run_naive.json` (`389,968` B / `380.8 KiB`).

---

## Privacy & Methodological Guardrails

- **No raw data or credentials in git:** `data/`, `accounts.db`, `cookies*`, `exports/`, and `reports/` are git-ignored.
- **Pseudonymisation:** Accounts under 10,000 followers are exported as stable per-case aliases (`Compte X #1`, `Compte X #2`, …), with `@handle` mentions scrubbed and X URLs rewritten to `https://x.com/i/web/status/<tweet_id>` (zero leaked handles across all 11 cases).
- **Verified vs. Parallel links:** Solid edges represent verified structural evidence (direct quotes, direct citations, Community Notes). Sources linked only by `NOTE_CITES` connect directly to the noted claim using a distinct dotted `CITED IN NOTE` style (never into upstream origin tweets). Keyword-matched public Telegram channel posts are kept separate and explicitly marked `PARALLEL TOPIC · UNVERIFIED` (Phase 2 `INFERRED` edge hook).
- **Synthetic transparency & technique-only scoring:** Vigie outputs declare `"synthetic": true` in `meta`, evaluate *manipulation techniques* rather than truth claims or individuals, and never expose internal `profile` or `is_canary` fields in public sentinel/signal records.
