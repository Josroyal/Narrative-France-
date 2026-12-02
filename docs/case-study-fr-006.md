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

### Methodological Transparency: What `fr-006` Proves vs. What Remains to Live-Test

Nothing about `mod_russia` or message `59869` was hardcoded in code or in [cases.yaml](../cases.yaml) (`telegram_channels: []` is empty for `fr-006`). However, it is important to distinguish the **two Telegram collection paths** in `s6_telegram.py`:

- **Path A — Direct Citation Extraction (`fetch_cited_telegram_posts`) — PROVEN LIVE on `fr-006`:**
  - The pipeline received only `seed_tweet_id` and `note_id` (selected after scanning `data/notes/` for live French notes containing a `t.me/` link).
  - From that input alone, the collector automatically extracted `https://t.me/mod_russia/59869` from the Community Note, scraped and cached `t.me/s/mod_russia/59869`, and built the verified `NOTE_CITES` edge (`+29.2 h`, `confidence = 1.0`). The same path also triggers automatically whenever any collected X post links to a `t.me/<channel>/<msg_id>` URL.
- **Path B — Blind Watchlist Hunting (`run_telegram` via `telegram_channels`) — PARTIALLY VERIFIED:**
  - When no `t.me/` URL is present, `run_telegram()` scans configured public channels within `[seed - window_days_before, seed + window_days_after]` and requires an exact canonical URL match, a 4-word source phrase match, or a perceptual `dHash` image match (`Hamming distance <= 8`).
  - **False-positive rejection is verified live** (`fr-004` and `fr-005` cleanly returned `0` matches instead of attaching stale 2024/2025 posts from `@trottasilvano` and `@stratpol`).
  - **Live blind true-positive discovery** (catching an unlinked Telegram post solely via `dHash` / exact URL / 4-word phrase inside the 7-day window) has **not** yet been exercised by `fr-006` and remains a test item for Phase 2 watchlist evaluation.

---

## 4. Institutional Methodologies Behind Our Cross-Platform Connections (VIGINUM, EEAS FIMI, DISARM)

Rather than guessing links with loose keyword searches (which produce false positives like matching a 2025 Telegram post to a 2026 tweet), our collector and audit design directly adapt the open-source investigation methodologies published by **VIGINUM (SGDSN)**, the **European External Action Service (EEAS)**, and the **DISARM Foundation**:

| Institutional Technique | How Agencies Use It | How Narrative Observatory Implements It | Status |
|---|---|---|---|
| **1. Strict Temporal Window (*Primo-diffusion* → Laundering → Amplification)** | VIGINUM's *Storm-1516* (May 2025) and *Matriochka* (June 2024) reports show cross-platform jumps from Telegram/portals onto X occur within **hours to a few days**, not months apart. | `s6_telegram.py` hard-enforces `[seed_time - window_days_before, seed_time + window_days_after]`. In `fr-006`, `tg:mod_russia/59869` precedes `@dupontaignan` by **+29.2 h** (and `@AlertesInfos` by **+10.6 h**). | **Active (Phase 1)** |
| **2. Direct Structural & URL Provenance** | Linking Telegram, web portals, and X through exact canonical URLs, direct `t.me/<channel>/<msg_id>` citations, and shared laundering infrastructure (*Portal Kombat* / `pravda-fr.com` mirrors, WHOIS/hosting clusters). | `urls.py` canonicalizes and unwraps shorteners (`t.co`, `bit.ly`); `s6_telegram.py` + `s7_edges.py` verify direct `t.me/<ch>/<id>` citations (`match_signal: "direct_citation"`, `confidence: 1.0`). | **Active (Phase 1)** |
| **3. Visual Asset Provenance (`dHash` / Watermark Tracking)** | In *Matriochka* and *Storm-1516*, identical images, cropped screenshots, or spoofed news watermarks are the primary smoking gun proving an asset crossed from Telegram to X. | `media.py` computes 64-bit perceptual difference hashes (`compute_dhash`, Hamming distance `<= 8`) on local `data/media/` images so re-compressed duplicates are detected across platforms without paid APIs. | **Active (Phase 1)** |
| **4. High-Specificity Fingerprint Gating (No Single-Word Matching)** | Avoiding generic topic words (`"ivermectine"`, `"sabotage"`) in favor of rare identifiers (bill codes like `"I-1358"`, exact 4+ word phrases, or copy-pasted *Matriochka* reply templates). | `s6_telegram.py` requires an exact URL match, a 4-word source-title phrase match inside the time window, or a `dHash` match — rejecting loose topical hits. | **Active (Phase 1)** |
| **5. Behavioral & TTP Taxonomy (DISARM / STIX / OpenCTI)** | EEAS FIMI reports combine the **DISARM Framework** (Tactics, Techniques, and Procedures — e.g., cross-posting, reply-section saturation, narrative laundering) with structured STIX indicators to characterize *behavior and content*, never guessing personal intent. | Reserved in `edges.edge_type = 'INFERRED'`, `edges.confidence`, and local `data/raw/` caches so Phase 2 can add DISARM technique tags, VIGINUM IOC domain watchlists, and synchronized-reply burst detection without re-scraping. | **Ready (Phase 2 hook)** |

> **Why this matters for `fr-006`:** Applying these exact gates eliminated false-positive 2024/2025 Telegram hits on `fr-004` and `fr-005` (`0` false positives) while surfacing `tg:mod_russia/59869` → `x:2005940689008263596` with **100% structural provenance**.

---

## 5. How to Audit Our Visualization Tool for Accuracy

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
- **Verified UI edge routing (Column `01` → noted claim):** Sources linked only by `NOTE_CITES` (including `tg:mod_russia/59869` and `themoscowtimes.com`) stay positioned in Column `01 ORIGINAL SOURCES` and connect with a distinct dotted, low-emphasis **`CITED IN NOTE`** edge directly to the noted claim (`@dupontaignan` in Column `03`), never into `@Compte X #1`. When presenting `fr-006`, still note chronologically that `tg:mod_russia/59869` (`29 Dec 04:44`) preceded `@Compte X #1` (`29 Dec 15:20`), whereas `themoscowtimes.com` (`30 Dec`) was published the next day as corroborating press counter-evidence cited by the Community Note.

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
- **Pseudonymisation check:** Confirm no private account (`followers < 10,000` or unknown follower count from syndication) has its handle exposed anywhere in `viewer/public/exports/fr-006.graph.json` (`0` leaked handles). Note that `x:2005660173562716404` is conservatively shown as **`Compte X #1`** with its exported `url` rewritten to `https://x.com/i/web/status/2005660173562716404` and `@handle` mentions scrubbed because X's syndication endpoint omits `followers_count` — privacy-by-default works even when metadata is incomplete.
- **No person-level labels:** Confirm that badges (`NOTED`, `ORIGIN`, `TELEGRAM`) describe **content / structural roles**, never accusing an individual account of intent or foreign interference.

### Vigie Hero Signal Cross-Reference (`vigie/`)
- `fr-006` serves as the default real-evidence hero signal (`sig_hero`) in `.venv/bin/python -m vigie.simulate --seed 42 --hero fr-006` (`exports/fr-006.graph.json`, with fallback to `viewer/public/exports/fr-006.graph.json`). Confirmed by `15` synthetic honest sentinels across `3` communities (`5` each), `sig_hero` releases `@4500ms` under M1/M2/M3 bridging (`k=3`) and `@7681ms` under `naive_threshold=12`, while a `200`-account coordinated burst (`sig_redteam`) is quarantined to `eff_w=1.00` and blocked from release in bridging mode.

---

## 6. Primary & Institutional References

### Case `fr-006` Primary Sources
1. **Russian Ministry of Defense (Telegram communiqué, 29 Dec 2025, 04:44 UTC):** `https://t.me/mod_russia/59869` (`246K` views)
2. **Quoted Upstream X Post (29 Dec 2025, 15:20 UTC):** `https://x.com/AlertesInfos/status/2005660173562716404`
3. **The Moscow Times (30 Dec 2025):** *"Valdai Residents Report No Signs of Claimed Ukrainian Drone Attack on Putin Residence"* — `https://www.themoscowtimes.com/2025/12/30/valdai-residents-report-no-signs-of-claimed-ukrainian-drone-attack-on-putin-residence-a91581`
4. **Noted Seed Tweet (`@dupontaignan`, 30 Dec 2025, 09:55 UTC):** `https://x.com/dupontaignan/status/2005940689008263596` (Community Note ID `2006050888318582914`)

### Government & FIMI Methodological References
5. **SGDSN / VIGINUM (May 2025):** *Analyse du mode opératoire informationnel russe Storm-1516* (Technical Report, TLP:CLEAR) — `https://www.sgdsn.gouv.fr/files/files/Publications/20250507_TLP-CLEAR_NP_SGDSN_VIGINUM_Rapport%20technique_Storm-1516.pdf`
6. **SGDSN / VIGINUM (June 2024):** *Matriochka : une campagne prorusse ciblant les médias et la communauté des fact-checkers* (Technical Report, SGDSN Publications) — `https://www.sgdsn.gouv.fr/`
7. **SGDSN / VIGINUM (Feb–Apr 2024):** *Portal Kombat : un réseau structuré et coordonné de propagande prorusse* (Technical Reports, SGDSN Publications) — `https://www.sgdsn.gouv.fr/`
8. **European External Action Service (EEAS):** *FIMI (Foreign Information Manipulation and Interference) Threat Reports & Methodology* — `https://www.eeas.europa.eu/`
9. **DISARM Foundation:** *DISARM Framework (Disinformation Analysis and Risk Management — TTP Taxonomy)* — `https://www.disarm.foundation/framework` · `https://github.com/DISARMFoundation/DISARMframeworks`

