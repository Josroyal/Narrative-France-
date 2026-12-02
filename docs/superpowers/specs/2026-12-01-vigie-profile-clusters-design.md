# Vigie: profile clusters on top of invites

Status: draft for review · 2026-12-01

## Why

The pitch says a link is confirmed when people who are genuinely different agree: volunteers are grouped by profile (city, age, job, how they use the platform, an onboarding survey), the way a streaming service groups viewers, and an AI-proposed link in the gray zone needs agreement across those groups. The engine today never looks at profiles. It groups volunteers only by who invited whom (Louvain on the invite graph) and caps accounts that vote in lockstep at one voice.

Profiles alone would be easy to fake: an attacker types whatever life they want into a survey. So profiles are added as a second layer, not a replacement. Profile clusters answer "are these people different?"; invites and voting behaviour answer "are these people really separate?". The Guard's new script depends on exactly this: 200 bots claim to be a nurse in Marseille, a student in Lille and a retiree in Lyon, and still collapse into one voice in one cluster.

## Goals, non-goals, anti-goals

- **Goal.** A signal is released in bridging mode only when 3 different profile clusters agree, each through voices from a separate branch of the invite network (or separate coordinated group).
- **Goal.** Everything that works today keeps working: one door means one voice (M2), the decoy costs 90% of the weight (M3), naive mode is unchanged.
- **Goal.** The demo run tells the Guard's new story (tap water) with every number replayed from the engine.
- **Non-goal.** Real users, a real survey screen, or learned behaviour profiles (approach C below).
- **Anti-goal.** Any political, religious or ethnic field in the survey. Any per-person survey answers leaving the engine. Any change that lets honest group reporting get excluded instead of counted as one voice.

## Constraints

- Deterministic: same seed, byte-identical JSON (existing test 4).
- No new dependencies. Plain Python is enough for 500 accounts.
- The ground-truth `profiles` (honest / attacker) in `scenario.py` stay unread by the algorithm modules (existing test). The new data is named **survey**, never `profile`, so the two can't be confused.
- Exports stay under the existing size budget (test 10) and expose only cluster ids and cluster labels, never survey answers.
- All accounts and surveys are synthetic and the export keeps `"synthetic": true`.

## Approaches considered

- **A · Profiles replace invites.** Simplest to explain, but 200 accounts declaring 200 different lives would spread across every cluster and only the lockstep check would stop them. The "one door" defence disappears.
- **B · Both layers (chosen).** Profile clusters for diversity, invites and behaviour for independence. Keeps every current defence and makes "you can fake a profile, not your behaviour" true in the engine.
- **C · Profiles learned only from behaviour (no survey).** Hardest to fake, but needs a simulated play history for 500 accounts and drops the onboarding survey the pitch describes.

## Design

### 1. The survey

Each `sentinel_joined` event may carry a `survey` object. Fields and allowed values (an allowlist, validated on load):

| Field | Values |
|---|---|
| `city` | Paris, Lille, Lyon, Bordeaux, Marseille |
| `age_band` | 18–24, 25–34, 35–49, 50–64, 65+ |
| `work` | student, education, health, retail, office, trades, media, retired |
| `rhythm` | commute, lunch, evening |
| `interests` | two of: transit, health, sport, food, local news, culture, weather |

A sentinel without a survey is its own singleton profile cluster (`solo:<id>`). This keeps hand-built test fixtures behaving as they do today.

### 2. Profile clusters (new module `vigie/survey_clusters.py`)

- Encode each survey as a one-hot vector (interests as a two-hot block).
- Cluster with a deterministic k-means: `k` from config (`surveys.k_clusters`, default 8), seeds picked by farthest-point from the lowest sorted sentinel id, a fixed number of iterations, ties broken by sorted id.
- Label each cluster from its most common value per field, e.g. "Lyon · 35–49 · education".
- Recomputed lazily, like communities: a `profiles_dirty` flag set when a sentinel joins.
- `Sentinel` gains `survey_cluster: Optional[str]` (code names say survey, never profile; the interface still calls them profile clusters). Survey answers are kept in engine state only, never in `to_public_dict`.

### 3. The release rule in bridging mode

Inputs per signal: each confirmer's effective weight, computed exactly as today (canary weights, then the coordinated-cluster cap).

1. **Independence group** of each confirmer: its flagged coordinated cluster if it has one, otherwise its invite community.
2. **Where a voice lands.** An uncapped confirmer's weight lands in its own profile cluster. A flagged coordinated cluster's whole capped voice lands in one place: the profile cluster most of its members belong to (ties to the lowest id). Bots spread across many claimed profiles therefore land back in one cluster, and an honest group's burst keeps its full voice instead of being split into fractions.
3. **Pairs.** Sum the landed weight for each (profile cluster, independence group) pair. A pair is eligible when its weight ≥ `min_community_weight` (1.0).
4. **Release** when a maximum bipartite matching between profile clusters and independence groups over eligible pairs has size ≥ `k` (3). Use networkx's matching, with nodes and edges sorted for determinism.

The `signal_released` payload adds the matched pairs: profile cluster ids and labels, independence group ids and labels. `communities` and `community_labels` remain for existing consumers.

Naive mode is unchanged.

### 4. Scenario (`vigie/scenario.py`, `vigie/config.yaml`)

- **Honest surveys.** Generated per group from a seeded distribution that is coherent but varied: Lyon teachers are mostly Lyon and education, with ages spread; Paris students mostly Paris, 18–24, student. The same group can fall across two or three profile clusters, as real people would.
- **Attacker surveys.** Spread evenly across cities, ages and jobs, faking diversity on purpose.
- **Story signals:**
  - `sig_redteam` becomes the tap-water message: « URGENT – Ne buvez pas l'eau du robinet à Lyon jusqu'à vendredi. Contamination détectée. Faites passer. », a twist of an invented pipe-work notice.
  - `sig_canary_1` becomes the TER biometric surcharge. Honest rejections move onto this same canary, so the film can show both sides of one decoy.
  - `sig_canary_2` takes a new absurd subject.
  - A new `sig_water_twist` (the notice → the forwarded message, stamped Twisted) replays the honest pattern that today releases `sig_real_2`: the 8 Lyon teachers' burst, then Paris, then Bordeaux confirmers. `sig_real_2` keeps its own run.

### 5. Exports and viewer

- `demo_run.json` and `demo_run_naive.json` gain `survey_clusters: [{id, label, size}]` and `survey_cluster` on each public sentinel.
- `viewer/src/vigie/data.ts` gets the new optional fields. No UI change in this piece.

### 6. Tests (`tests/test_vigie.py`)

Update the existing fixtures where the rule change alters an expected outcome, and add:
- 200 accounts with surveys across 5 profile clusters but one invite community: not released, and they land in one profile cluster.
- 3 profile clusters through 3 independence groups: released.
- 3 profile clusters all from one invite community: not released.
- An honest burst of 8 with mixed surveys: one full voice in its plurality cluster, base weights untouched.
- The survey allowlist rejects any other field.
- No survey answer appears in any export.
- Scenario outcomes: hero released, `sig_water_twist` released by Lyon, Paris and Bordeaux in that order, red-team held in bridging and released in naive mode, every attacker penalised by the canary.

### 7. Docs

Update PRODUCT.md (the €80 proof point becomes tap water; profile clusters plus invites), the Vigie section of README.md, and DESIGN.md where it names the old story.

## Acceptance

- `pytest tests/test_vigie.py` passes, old and new tests.
- Re-running the simulation reproduces byte-identical JSON for the same seed.
- In the bridging run, the tap-water message is held and `sig_water_twist` is released through three profile clusters whose labels read as clearly different people.

## Left to the builder

- Exact per-group survey distributions, as long as the scenario outcomes above hold.
- The number of k-means iterations and the exact one-hot layout.
- Whether `k_clusters` 8 needs tuning to make the profile cluster labels read well.
