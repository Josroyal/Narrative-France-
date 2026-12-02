# Vigie profile clusters Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Release a signal in bridging mode only when 3 different survey (profile) clusters agree through voices from 3 separate invite branches or coordinated groups, and replay the Guard's tap-water story from the engine.

**Architecture:** A new pure module `vigie/survey_clusters.py` validates surveys and clusters them with a deterministic k-means. The engine keeps surveys in state, recomputes clusters lazily like communities, lands each voice in a (survey cluster, independence group) pair, and releases on a maximum bipartite matching of size ≥ k. The scenario gains synthetic surveys and the tap-water signals; exports gain cluster ids and labels only.

**Tech Stack:** Python 3.12, networkx 3.7, pyyaml, pytest. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-01-vigie-profile-clusters-design.md`

## Global Constraints

- No new dependencies; plain Python plus networkx.
- Same seed → byte-identical `demo_run.json` / `demo_run_naive.json` (existing `test_4`).
- Code names say **survey**, never `profile`, `profiles` or `ground_truth`, in `engine.py`, `audit.py`, `communities.py` and the new `survey_clusters.py` (the existing AST test enforces this; add the new module to its list).
- Survey allowlist only: `city`, `age_band`, `work`, `rhythm`, `interests`. No political, religious or ethnic field, ever.
- No survey answer appears in any export; only `survey_cluster` ids and `{id, label, size}` cluster records.
- Exports stay under the existing size budget (`test_10`, 400 KB) and keep `"synthetic": true`.
- Naive mode behaviour is unchanged.
- Interface copy in English; signal titles and descriptions in French.
- **Do not commit.** The user commits only when they ask.

## Review Focus

- A coordinated cluster whose confirming members tie between two survey clusters must land in the lowest cluster id, every run (Task 2, `test_land_voices_tie_goes_to_lowest_id`).
- A sentinel that joins after confirmations have started must get its survey cluster before the next confirmation is scored (Task 2, `test_late_joiner_gets_survey_cluster`).
- Fewer distinct surveys than `k` must not crash or create empty clusters (Task 1, `test_k_capped_by_distinct_surveys`).
- A voice weakened by the decoy (0.1) must not make a pair eligible on its own (Task 2, `test_matching_ignores_pairs_below_min_weight`).
- The new export fields must not push either JSON over 400 KB (Task 3, existing `test_10`).

---

### Task 1: Survey validation and deterministic survey clusters

**Files:**
- Create: `vigie/survey_clusters.py`
- Test: `tests/test_vigie.py` (append)

**Interfaces:**
- Produces:
  - `CITIES = ("Paris", "Lille", "Lyon", "Bordeaux", "Marseille")`
  - `AGE_BANDS = ("18–24", "25–34", "35–49", "50–64", "65+")`
  - `WORK = ("student", "education", "health", "retail", "office", "trades", "media", "retired")`
  - `RHYTHMS = ("commute", "lunch", "evening")`
  - `INTERESTS = ("transit", "health", "sport", "food", "local news", "culture", "weather")`
  - `@dataclass(frozen=True) class Survey: city: str; age_band: str; work: str; rhythm: str; interests: Tuple[str, str]` (interests stored sorted by `INTERESTS` order)
  - `parse_survey(raw: Mapping[str, Any]) -> Survey`, raising `ValueError` on any missing or extra key, any value outside its tuple, or interests that are not exactly 2 distinct allowed values.
  - `cluster_surveys(surveys: Mapping[str, Survey], k: int, max_iter: int = 20) -> Tuple[Dict[str, str], Dict[str, Dict[str, Any]]]`, returning `(sentinel_id -> cluster_id, cluster_id -> {"id", "label", "size"})`.

- [ ] **Step 1: Write the failing tests**

```python
from vigie.survey_clusters import Survey, cluster_surveys, parse_survey

def _s(city, age, work, rhythm="evening", interests=("transit", "health")):
    return {"city": city, "age_band": age, "work": work, "rhythm": rhythm, "interests": list(interests)}

def test_parse_survey_rejects_unknown_field():
    raw = _s("Lyon", "35–49", "education"); raw["politics"] = "left"
    with pytest.raises(ValueError): parse_survey(raw)

def test_parse_survey_rejects_unknown_value():
    with pytest.raises(ValueError): parse_survey(_s("Nice", "35–49", "education"))

def test_parse_survey_requires_two_distinct_interests():
    with pytest.raises(ValueError): parse_survey(_s("Lyon", "35–49", "education", interests=("sport", "sport")))

def test_cluster_surveys_deterministic_with_labels():
    surveys = {}
    for i in range(4): surveys[f"a{i}"] = parse_survey(_s("Lyon", "35–49", "education"))
    for i in range(4): surveys[f"b{i}"] = parse_survey(_s("Paris", "18–24", "student", "commute", ("sport", "culture")))
    for i in range(4): surveys[f"c{i}"] = parse_survey(_s("Marseille", "65+", "retired", "lunch", ("food", "weather")))
    first = cluster_surveys(surveys, k=3)
    assert first == cluster_surveys(surveys, k=3)
    node_to, meta = first
    assert sorted(meta) == ["sc_01", "sc_02", "sc_03"]
    assert node_to["a0"] == "sc_01" and node_to["b0"] == "sc_02" and node_to["c0"] == "sc_03"
    assert meta["sc_01"] == {"id": "sc_01", "label": "Lyon · 35–49 · education", "size": 4}

def test_k_capped_by_distinct_surveys():
    surveys = {f"x{i}": parse_survey(_s("Lille", "25–34", "media")) for i in range(5)}
    node_to, meta = cluster_surveys(surveys, k=8)
    assert list(meta) == ["sc_01"] and set(node_to.values()) == {"sc_01"}
```

- [ ] **Step 2: Run them and see them fail**

Run: `.venv/bin/python -m pytest tests/test_vigie.py -k "survey" -v`
Expected: FAIL, `ModuleNotFoundError: vigie.survey_clusters`

- [ ] **Step 3: Implement `parse_survey` and `cluster_surveys` in `vigie/survey_clusters.py`**

Encoding: one-hot blocks in field order city, age_band, work, rhythm, then a two-hot interests block, each in its tuple's order. The algorithm, which the tests alone don't pin:

```
ids = sorted(surveys); vecs = [encode(surveys[i]) for i in ids]
k = min(k, number of distinct vectors)
centroids = [vecs[0]]
while len(centroids) < k:
    pick the id whose squared distance to its nearest centroid is largest (ties: lowest id)
repeat up to max_iter:
    assign each id to its nearest centroid (ties: lowest centroid index)
    recompute each centroid as the mean of its members; stop when assignments don't change
number clusters sc_01, sc_02, ... ordered by each cluster's lowest member id (drop empty ones)
label = most common city · age_band · work among members (ties: tuple order)
```

- [ ] **Step 4: Run the tests and see them pass**

Run: `.venv/bin/python -m pytest tests/test_vigie.py -k "survey" -v`
Expected: 5 passed

- [ ] **Step 5: No commit** (user rule)

---

### Task 2: Engine: survey state, voice landing and the matching release rule

**Files:**
- Modify: `vigie/model.py` (`Sentinel`, `SignalStatus`)
- Modify: `vigie/audit.py` (two new pure functions)
- Modify: `vigie/engine.py` (state, `apply` on `sentinel_joined`, `ensure_survey_clusters`, `_score_signals_and_releases`, `_signal_status_dict`)
- Modify: `vigie/config.yaml` (new `surveys:` block with `k_clusters: 8`, `max_iter: 20`)
- Test: `tests/test_vigie.py` (append; update `test_2` explain assertion; add `survey_clusters.py` to the forbidden-name test's file list)

**Interfaces:**
- Consumes: `parse_survey`, `cluster_surveys`, `Survey` from Task 1.
- Produces:
  - `Sentinel.survey_cluster: Optional[str] = None`, included in `to_public_dict()` as `"survey_cluster"`.
  - `SignalStatus.matched_pairs: Tuple[Tuple[str, str], ...] = ()`, sorted `(survey_cluster_id, independence_group_id)` pairs.
  - `EngineState` gains `surveys: Dict[str, Survey]`, `survey_clusters: Dict[str, Dict[str, Any]]`, `surveys_dirty: bool`.
  - `ensure_survey_clusters(state: EngineState) -> EngineState`. Sentinels without a survey get `survey_cluster = f"solo:{sid}"` and are not passed to k-means.
  - `audit.land_voices(eff_weights: Dict[str, float], survey_cluster_of: Dict[str, str], community_of: Dict[str, str], clusters: Iterable[FlaggedCluster]) -> Dict[Tuple[str, str], float]`. An unflagged confirmer lands `(its survey cluster, its community)`. A flagged cluster's confirmers on this signal land their summed weight in one pair, `(plurality survey cluster among them, cluster.id)`, ties to the lowest id.
  - `audit.max_independent_matching(landed: Dict[Tuple[str, str], float], min_weight: float) -> Tuple[Tuple[str, str], ...]`. Bipartite graph over pairs with weight ≥ `min_weight - 1e-9`, nodes added sorted, `nx.bipartite.hopcroft_karp_matching` with the survey clusters as `top_nodes`; returns sorted matched pairs.
  - `signal_released` payload (bridging) adds `survey_clusters`, `survey_cluster_labels`, `independence_groups`; `community_labels` becomes, per matched pair, the invite community label (for a flagged cluster: the label of the community most of its members belong to). Explain: `f"released: {n} survey clusters ({labels}) through {n} separate groups (>={min:.1f}, k={k})"`.
  - `_signal_status_dict` adds `"matched_pairs": len(st.matched_pairs)`.

- [ ] **Step 1: Write the failing tests**

```python
from vigie.audit import land_voices, max_independent_matching
from vigie.model import FlaggedCluster

def test_land_voices_flagged_cluster_lands_in_plurality():
    cl = FlaggedCluster(id="cluster_01", members=frozenset({"m1","m2","m3","m4","m5"}), reasons=("burst",))
    eff = {m: 0.2 for m in cl.members}
    sc = {"m1": "sc_02", "m2": "sc_02", "m3": "sc_01", "m4": "sc_03", "m5": "sc_04"}
    assert land_voices(eff, sc, {m: "comm_05" for m in sc}, [cl]) == {("sc_02", "cluster_01"): pytest.approx(1.0)}

def test_land_voices_tie_goes_to_lowest_id():
    cl = FlaggedCluster(id="cluster_01", members=frozenset({"m1","m2"}), reasons=("burst",))
    out = land_voices({"m1": 0.5, "m2": 0.5}, {"m1": "sc_03", "m2": "sc_02"}, {"m1": "c", "m2": "c"}, [cl])
    assert list(out) == [("sc_02", "cluster_01")]

def test_matching_needs_separate_groups():
    assert len(max_independent_matching({("A","g1"):1.0, ("B","g1"):1.0, ("C","g1"):1.0}, 1.0)) == 1
    assert max_independent_matching({("A","g1"):1.0, ("B","g2"):1.0, ("C","g3"):1.0}, 1.0) == (("A","g1"),("B","g2"),("C","g3"))

def test_matching_ignores_pairs_below_min_weight():
    assert max_independent_matching({("A","g1"):1.0, ("B","g2"):0.1, ("C","g3"):1.0}, 1.0) == (("A","g1"),("C","g3"))
```

Plus three engine tests built on `_make_three_community_events((10, 10, 10))`, with a helper that adds a `survey` to each `sentinel_joined` payload and confirmations spaced 6000 ms apart (so no burst):
- `test_three_survey_clusters_one_community_not_released`: 6 confirmers from `groups[0]` with three distinct surveys → `released is False`, `len(matched_pairs) == 1`.
- `test_three_survey_clusters_three_communities_released`: one confirmer from each group, three distinct surveys → `released is True`, explain contains `"3 survey clusters"`.
- `test_late_joiner_gets_survey_cluster`: a surveyed sentinel joins after the first confirmation; after its own confirmation, `state.sentinels[sid].survey_cluster` starts with `"sc_"`.

- [ ] **Step 2: Run them and see them fail**

Run: `.venv/bin/python -m pytest tests/test_vigie.py -k "land_voices or matching or survey_clusters or late_joiner" -v`
Expected: FAIL, `ImportError: cannot import name 'land_voices'`

- [ ] **Step 3: Implement the model fields, the two audit functions and the engine changes**

In `apply`, `sentinel_joined` parses `p.get("survey")` when present, stores it in `surveys` and sets `surveys_dirty=True`. Before scoring a confirmation, call `ensure_survey_clusters` next to `ensure_communities`. In bridging mode, replace the `len(counted_comms) >= k_comms` condition with `len(matched_pairs) >= k_comms`. Keep computing `counted_comms` exactly as today, since existing snapshots and consumers read it.

- [ ] **Step 4: Run the whole engine suite**

Run: `.venv/bin/python -m pytest tests/test_vigie.py -v`
Expected: the new tests pass, and `test_1`, `test_2` (explain assertion updated to `"3 survey clusters"`), `test_2b`, `test_6` and `test_7` pass. Scenario tests (`test_3`, `test_5`, `test_8`, `test_10`) may fail until Task 3 adds surveys. Note which ones fail.

- [ ] **Step 5: No commit** (user rule)

---

### Task 3: Scenario surveys, the tap-water story, exports

**Files:**
- Modify: `vigie/scenario.py`, `vigie/config.yaml` (`population.survey_profiles` per honest group, `scenario` story keys)
- Modify: `vigie/simulate.py` (`serialize_run`: `survey_clusters` list; signals gain `matched_pair_count`)
- Regenerate: `viewer/public/vigie/demo_run.json`, `viewer/public/vigie/demo_run_naive.json`
- Test: `tests/test_vigie.py` (append)

**Interfaces:**
- Consumes: Task 2's `survey` payload on `sentinel_joined`, `SignalStatus.matched_pairs` and the release payload fields.
- Produces:
  - Every honest `sentinel_joined` payload carries a `survey` sampled with `random.Random(seed * 1000 + group_index)` from its group's config. Config shape per group id: `city`, `city_share: 0.9` (the rest drawn uniformly from the other cities), `work: {value: weight}`, `age_bands: [..]`, `rhythms: [..]`, `interests: [..]`.
  - Attackers' surveys cycle round-robin through every city, age band, work, rhythm and interest pair (deliberately fake diversity).
  - Signals (French):
    - `sig_redteam` title `URGENT – Ne buvez pas l'eau du robinet à Lyon jusqu'à vendredi`, description `Message transféré déformant un avis de travaux sur une seule rue (coupure d'eau d'une journée) en contamination de toute la ville.`, techniques `("fabricated_official_source", "urgency_framing", "decontextualised_quote")`.
    - `sig_canary_1` title `Note SNCF : surtaxe biométrique sur les billets TER régionaux`.
    - `sig_canary_2` title `Arrêté municipal : casque obligatoire pour les piétons le dimanche`.
    - New `sig_water_twist`, role `real`, case `None`, title `Avis de travaux (une rue, un jour) → « Ne buvez pas l'eau du robinet à Lyon »`, techniques `("decontextualised_quote", "selective_omission")`, submitted at `water_twist_submit_ms: 2600`.
  - Honest canary rejections target `sig_canary_1` (config key `honest_canary_reject_signal: sig_canary_1`).
  - `sig_water_twist` confirmations: the 8 Lyon `coreg_members` in a burst from `water_twist_burst_start_ms: 64000` over `water_twist_burst_window_ms: 2500`, then members 2 and 3 of groups 3 (Paris) and 4 (Bordeaux) from `water_twist_other_start_ms: 76000`, every `water_twist_other_step_ms: 2500`, Paris first. `sig_real_2`'s run is untouched.

- [ ] **Step 1: Write the failing tests**

```python
def test_11_water_twist_released_by_lyon_paris_bordeaux(tmp_path):
    cfg = load_vigie_config()
    bridging, naive = run_demo(seed=42, hero_case_id="fr-006", config=cfg, out_dir=tmp_path / "e", sync_viewer=False)
    rel = [e for e in bridging["events"] if e["type"] == "signal_released" and e["payload"]["signal_id"] == "sig_water_twist"]
    assert len(rel) == 1
    assert set(rel[0]["payload"]["community_labels"]) == {"Lyon teachers", "Paris students", "Bordeaux association"}
    assert len(set(rel[0]["payload"]["survey_clusters"])) == 3
    assert rel[0]["t_ms"] == 81000  # first Bordeaux confirmation

def test_12_attackers_spread_across_survey_clusters_still_one_voice():
    cfg = load_vigie_config()
    events, truth = build_demo_scenario(cfg, seed=42, hero_case_id="fr-006")
    state, _, _ = run_events(events, cfg, mode="bridging")
    attackers = [sid for sid, role in truth["profiles"].items() if role == "attacker"]
    assert len({state.sentinels[a].survey_cluster for a in attackers}) >= 5
    st = state.signal_status["sig_redteam"]
    assert st.released is False and len(st.matched_pairs) <= 1

def test_13_exports_never_contain_survey_answers(tmp_path):
    cfg = load_vigie_config()
    bridging, _ = run_demo(seed=42, hero_case_id="fr-006", config=cfg, out_dir=tmp_path / "e", sync_viewer=False)
    text = json.dumps(bridging["sentinels"]) + json.dumps(bridging["events"])
    for key in ("age_band", "rhythm", "interests", '"work"'):
        assert key not in text
    assert set(bridging["sentinels"][0]) == {"id", "community", "survey_cluster", "weight", "weight_history"}
    assert all(set(c) == {"id", "label", "size"} for c in bridging["survey_clusters"])
```

- [ ] **Step 2: Run them and see them fail**

Run: `.venv/bin/python -m pytest tests/test_vigie.py -k "test_11 or test_12 or test_13" -v`
Expected: FAIL (no `sig_water_twist`, no surveys)

- [ ] **Step 3: Implement the scenario, config and export changes**

Tune only the per-group survey distributions (not timings) until `test_3`, `test_5`, `test_8` and the new tests pass. The hero's three confirmers and `sig_real_2`'s confirmers must reach three distinct survey clusters.

- [ ] **Step 4: Run the full suite and regenerate the demo JSON**

Run: `.venv/bin/python -m pytest tests/test_vigie.py -v`
Expected: all pass, including `test_4` (byte-identical) and `test_10` (< 400 KB)

Run: `.venv/bin/python -m vigie.simulate --seed 42 --hero fr-006` (the existing entry point, which syncs `viewer/public/vigie/`)
Expected: the printed summary shows `sig_water_twist` released, `sig_redteam` held in bridging and released in naive.

- [ ] **Step 5: No commit** (user rule)

---

### Task 4: Viewer types and docs

**Files:**
- Modify: `viewer/src/vigie/data.ts` (optional `survey_cluster` on sentinels; optional `survey_clusters` on the run; optional `survey_clusters`, `survey_cluster_labels`, `independence_groups` on the release payload)
- Modify: `PRODUCT.md` (demo proof point → tap water; consensus = profile clusters plus invites), `README.md` (Vigie section), `DESIGN.md` (lines naming the €80 story)

- [ ] **Step 1: Add the optional fields in `data.ts`; nothing reads them yet**

- [ ] **Step 2: Type-check and build**

Run: `cd viewer && npx tsc --noEmit && npm run build`
Expected: no errors

- [ ] **Step 3: Update the three docs.** PRODUCT.md's demo proof point reads: 200 attacker accounts, entering through three bought invites, push a forwarded message telling Lyon not to drink its tap water; naive click-counting labels it as repeating an official notice, while Vigie holds it and records the twist once three profile clusters from separate invite branches agree. Keep every "synthetic" label.

- [ ] **Step 4: Check the docs no longer mention the €80 story**

Run: `grep -rn "80 €\|€80\|DAB" PRODUCT.md README.md DESIGN.md`
Expected: no output

- [ ] **Step 5: No commit** (user rule)
