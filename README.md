# Narrative Observatory France — Phase 1 MVP

**Team MX7** · Artefact Adopt AI Hackathon (Grand Palais, Challenge 4)

Collects, caches, verifies, and visualizes disinformation propagation cascades in France — tracing narratives from primary press/official sources through X (Twitter), parallel public Telegram channels, and Community Notes.

---

## Quick Start — Run the Viewer (works immediately on clone)

5 verified, pseudonymised French cases (`fr-001`..`fr-005`) and their resized thumbnails (`~2.7 MB` total) are bundled in `viewer/public/`:

```bash
cd viewer
npm install
npm run dev
```

Open **`http://localhost:5173/`**:
- **Universe View:** Explore all 5 cases as draggable editorial dossiers, click **Quick peek** for satellite previews, or sort by **Free Canvas / Timeline / Virality**.
- **Case View:** Watch each cascade assemble, click any card to expand it inline, drag cards with live repulsion physics, or click an orbital **Spread Cluster** to expand its quote/reply tree.

---

## Collector Pipeline (Python >= 3.10)

Raw scraping data (`data/`, `exports/`, `reports/`, `accounts.db`, `cookies*`) stays strictly local and is git-ignored.

### 1. Setup
```bash
python3.12 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python -m pytest -v tests/test_collector.py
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

## Privacy & Methodological Guardrails

- **No raw data or credentials in git:** `data/`, `accounts.db`, `cookies*`, `exports/`, and `reports/` are git-ignored.
- **Pseudonymisation:** Accounts under 10,000 followers are exported as stable per-case aliases (`Compte X #1`, `Compte X #2`, …).
- **Verified vs. Parallel links:** Solid edges represent verified structural evidence (direct quotes, direct citations, Community Notes). Keyword-matched public Telegram channel posts are kept separate and explicitly marked `PARALLEL TOPIC · UNVERIFIED` (Phase 2 `INFERRED` edge hook).
