# Case Study & Visualization Audit — `fr-006` (*Valdaï : communiqué Telegram MoD → X*)

**Case ID:** `fr-006`
**Event Window:** 29–31 December 2025 (45.5 hours from first Telegram communiqué to public Community Note)
**Platforms Covered:** Telegram (`@mod_russia`) · Web Press (`themoscowtimes.com`) · X (`@AlertesInfos` / `Compte X #1` → `@dupontaignan` + 30+ quotes/replies)
**QA Status:** **9/9 PASS** (`0` causal anomalies, `6` logged-in X requests used)

---

## 1. Why This Case Is Relevant (Challenge 4 / VIGINUM Lens)

`fr-006` is a textbook **cross-platform narrative distortion** case in French public debate:

1. **Primary record on Telegram (`246K` views):** On **29 Dec 2025 at 04:44 UTC**, the Russian Ministry of Defense's official Telegram channel (`t.me/mod_russia/59869`) published a routine overnight air-defense communiqué listing 89 intercepted drones — including **18 over Novgorod Oblast** — with **no claim** of an assassination attempt on Vladimir Putin's Valdai residence.
2. **Viral escalation on French X (+10.6 hours):** At **15:20 UTC**, a viral French breaking-news post (`x:2005660173562716404`, **12,164 likes**, **743 replies**) reframed the event as *"ALERTE INFO | L'Ukraine aurait tenté d'ASSASSINER Vladimir Poutine en visant sa résidence dans la région de Novgorod. La Russie va RIPOSTER..."*
3. **French political amplification (+18.6 hours):** On **30 Dec 2025 at 09:55 UTC**, French politician Nicolas Dupont-Aignan (`@dupontaignan`, **56,383 views**, **645 likes**, **247 RTs**, **32 quotes**, **428 replies**) quoted that viral post to argue it proved *"Zelensky et le système qui l'entoure ne veulent pas de la paix"*.
4. **Independent reporting & Community Note verification (+7.3 hours to creation, +16.3 hours to public display):** *The Moscow Times* reported on 30 Dec that Valdai residents observed no alerts or explosions. A French Community Note (`2006050888318582914`) directly cited **both** `t.me/mod_russia/59869` and *The Moscow Times* to restore factual context.

Unlike keyword-only Telegram matches, the Telegram link in `fr-006` is **100% structurally verified** (`match_signal: "direct_citation"`, `delta_t = +29.2 hours`).

---

## 2. Exact Chronology & Evidence Ledger

| Timestamp (UTC) | Δt from T0 | Platform | Node ID | Actor (Exported) | Role | Key Metrics |
|---|---:|---|---|---|---|---|
| `2025-12-29 04:44:46` | `+0.0 h` | Telegram | `tg:mod_russia/59869` | `mod_russia` | Verified Telegram source | `246,000` views |
| `2025-12-29 15:20:23` | `+10.6 h` | X | `x:2005660173562716404` | `Compte X #1` *(pseudonymised)* | `patient_zero_x` (quoted parent) | `12,164` likes · `743` replies |
| `2025-12-30 00:00:00` | `+19.3 h` | Web | `web:e4ad4d142c66ec5a` | `themoscowtimes.com` | `origin` (press report) | — |
| `2025-12-30 09:55:03` | `+29.2 h` | X | `x:2005940689008263596` | `dupontaignan` | `seed` (noted claim) | `645` likes · `247` RTs · `32` quotes · `428` replies · `56.4k` views |
| `2025-12-30 17:12:57` | `+36.5 h` | X Note | `note:fr-006` | Community Notes | Note created | Cites `mod_russia/59869` + `themoscowtimes.com` |
| `2025-12-31 02:14:16` | `+45.5 h` | X Note | `note:fr-006` | Community Notes | Note first shown publicly | Rated `CURRENTLY_RATED_HELPFUL` |

---

## 3. How `fr-006` Was Extracted (Reproducible Pipeline)

Every step ran through [collector/run_case.py](../collector/run_case.py) with disk-first caching (`data/raw/`):

1. **Seed Discovery (Direct `t.me/` scan of Community Notes TSVs):**
   - Streamed `data/notes/notes-*.tsv` joined with `noteStatusHistory-*.tsv` for `CURRENTLY_RATED_HELPFUL`, misleading, French notes (`>= 2025-01-01`) whose `summary` directly cited a `https://t.me/<channel>/<msg_id>` URL.
   - Verified both `x:2005940689008263596` (syndication `200 OK`) and `t.me/s/mod_russia/59869` (`200 OK`) were live.
2. **Step 2 — Seed Hydration (`s2_hydrate.py`):**
   - Hydrated `x:2005940689008263596` via X's public syndication endpoint (no login), capturing `quoted_id = x:2005660173562716404`.
3. **Step 3 — Backward Walk (`s3_backward.py`):**
   - Automatically followed `quoted_id` upstream to hydrate `x:2005660173562716404` (`visited=2`, `unresolved=0`).
4. **Step 4 — Web Source Extraction (`s4_sources.py`):**
   - Fetched `https://www.themoscowtimes.com/2025/12/30/valdai-residents-report-no-signs-of-claimed-ukrainian-drone-attack-on-putin-residence-a91581` with `httpx` + `truststore`, extracted title/date/lead via `trafilatura`, and cached raw HTML in `data/raw/article/`.
5. **Step 5 — Forward Expansion on X (`s5_forward_x.py`):**
   - Used `twscrape` (cookie-only, sequential, `5–10 s` jitter) on the 2 key tweets (`dupontaignan` + quoted parent) and the article URL.
   - Consumed only **6 X requests** (out of 80/case budget) to collect quotes, URL shares, and replies.
6. **Step 6 — Verified Telegram Extraction (`s6_telegram.py`):**
   - `fetch_cited_telegram_posts()` detected `https://t.me/mod_russia/59869` in `cases.note_urls_json`, fetched `https://t.me/s/mod_russia/59869`, cached raw HTML in `data/raw/telegram/`, and stored `tg:mod_russia/59869` with `match_signal = "direct_citation"`.
7. **Steps 7–9 — Edges, Export, QA (`s7_edges.py`, `s9_export.py`, `s8_qa.py`):**
   - Rebuilt **93 structural edges** in SQLite (`0` causal anomalies).
   - Exported **35 visible nodes**, **34 edges**, **69 animation events** to `exports/fr-006.graph.json` (synced to [viewer/public/exports/fr-006.graph.json](../viewer/public/exports/fr-006.graph.json)).
   - Passed **9/9 QA checks** (`reports/fr-006.qa.md`).

---

## 4. How to Audit Our Visualization Tool for Accuracy

To verify that what appears on screen in **`http://localhost:5173/`** faithfully reflects ground-truth data (and introduces no fabricated links or distortions), run this **5-point audit protocol**:

### Audit 1 — Raw-to-UI Provenance (No Hallucinated Nodes)
Every card in the UI must trace back to an exact cached file on disk (`data/raw/`) and a live external URL.
- **In the UI:** Click any card to expand it inline → click **`View on X ↗`**, **`View on Telegram ↗`**, or **`Read on themoscowtimes.com ↗`** to compare the card's text, date, and metrics directly against the live source.
- **In SQLite:** Verify every exported node has a `raw_ref` file on disk:
```bash
.venv/bin/python -c "
import json, sqlite3
from pathlib import Path

conn = sqlite3.connect('data/observatory.sqlite')
g = json.load(open('viewer/public/exports/fr-006.graph.json'))
missing_raw = []
for n in g['nodes']:
    if n['kind'] in ('echo', 'missing'): continue
    row = conn.execute('SELECT raw_ref FROM posts WHERE post_id=?', (n['id'],)).fetchone()
    if not row or not row[0] or not Path(row[0]).exists():
        missing_raw.append((n['id'], row))
print('Exported nodes:', len(g['nodes']), '| Missing raw files:', len(missing_raw))
"
```

### Audit 2 — Edge Semantics & Causal Honesty
Always verify *why* two cards are connected — never confuse **counter-evidence cited by a Community Note** with **a source linked by the tweet itself**:
- **Check in JSON (`edges[].type`):**
  - `QUOTES` / `REPLIES_TO`: verified X structural parent → child (`x:2005660173562716404` → `x:2005940689008263596`, `+18.58 h`).
  - `CITES_SOURCE`: verified outbound URL directly inside a tweet (`web:e4ad4d142c66ec5a` → `x:2005992246047543412`).
  - `NOTE_CITES`: verified URL cited inside the Community Note (`tg:mod_russia/59869` → `x:2005940689008263596`, `+29.17 h`; `web:e4ad4d142c66ec5a` → `x:2005940689008263596`, `+9.92 h`).
  - `INFERRED`: reserved for unverified/Phase-2 links (must always render dashed and labeled `UNVERIFIED`).
- **Known UI nuance to check when demoing:** In `Case View`, Column `01 ORIGINAL SOURCES` connects left-to-right into Column `02` for clean reading flow. When presenting `fr-006`, explain clearly that `tg:mod_russia/59869` (`29 Dec 04:44`) preceded the viral X post (`29 Dec 15:20`), whereas `themoscowtimes.com` (`30 Dec`) was published the next day as **corroborating press counter-evidence cited by the Community Note**.

### Audit 3 — Timestamps & Causal Order (`delta_t_ms >= 0`)
Run the automated QA check or inspect `reports/fr-006.qa.md`:
- Verify **0 future timestamps**, **0 null timestamps** on X/Telegram posts, and **0 causal anomalies** (`delta_t_ms < 0`).
- Verify displayed `Δt` badges on edges match `target.time_iso - source.time_iso`.

### Audit 4 — Pruning & Aggregation Honesty (Nothing Silently Dropped)
The viewer shows **35 visible nodes** out of all collected items so the screen stays readable, while collapsing lower-engagement reactions into orbital **Spread Clusters** and `echo` nodes.
- **Audit check:** Verify the counts shown on the orbital Spread Clusters (`+N quotes · shares · replies`) match the underlying `edges` in `data/observatory.sqlite` (`93` total edges for `fr-006`):
```bash
.venv/bin/python -c "
import sqlite3
conn = sqlite3.connect('data/observatory.sqlite')
for row in conn.execute('SELECT edge_type, COUNT(*) FROM edges WHERE case_id=\"fr-006\" GROUP BY edge_type'):
    print(row)
"
```

### Audit 5 — Privacy & Neutrality Guardrails
- **Pseudonymisation check:** Confirm no private account (`followers < 10,000` or unknown follower count from syndication) has its handle exposed in `viewer/public/exports/fr-006.graph.json`. Note that `x:2005660173562716404` is conservatively shown as **`Compte X #1`** because X's syndication endpoint omits `followers_count` — privacy-by-default works even when metadata is incomplete.
- **No person-level labels:** Confirm that badges (`NOTED`, `ORIGIN`, `TELEGRAM`) describe **content / structural roles**, never accusing an individual account of intent or foreign interference.
