"""Tests for the Vigie sentinel-network engine (M1 + M2 + M3)."""

import ast
import hashlib
import json
from pathlib import Path
import shutil
from typing import Any, Dict, List, Tuple

import pytest

from vigie import ROOT_DIR, load_case_evidence, load_vigie_config
from vigie.audit import compute_signal_effective_weights
from vigie.engine import apply, create_initial_state, ensure_communities, run_events
from vigie.model import Event
from vigie.scenario import build_demo_scenario
from vigie.simulate import run_demo, serialize_run


def _make_three_community_events(
    group_sizes: Tuple[int, int, int] = (30, 10, 10),
) -> Tuple[List[Event], List[List[str]]]:
    """Build deterministic setup events for 3 dense, sparsely bridged communities."""
    events: List[Event] = []
    groups: List[List[str]] = []
    counter = 1
    for g_idx, sz in enumerate(group_sizes):
        members: List[str] = []
        for m_idx in range(sz):
            sid = f"t_{counter:03d}"
            counter += 1
            members.append(sid)
            payload: Dict[str, Any] = {"sentinel_id": sid}
            if m_idx == 0:
                payload["chapter_label"] = f"Group {g_idx + 1}"
            events.append(Event(t_ms=0, type="sentinel_joined", payload=payload))
        groups.append(members)

    # Dense intra-group clique so Louvain cleanly separates the 3 groups
    for members in groups:
        for i in range(len(members)):
            for j in range(i + 1, len(members)):
                events.append(
                    Event(t_ms=0, type="vouch_added", payload={"u": members[i], "v": members[j]})
                )

    # Single sparse bridge between Group 1 -> Group 2 -> Group 3
    events.append(Event(t_ms=0, type="vouch_added", payload={"u": groups[0][0], "v": groups[1][0]}))
    events.append(Event(t_ms=0, type="vouch_added", payload={"u": groups[1][0], "v": groups[2][0]}))

    events.append(
        Event(
            t_ms=100,
            type="signal_submitted",
            payload={
                "signal_id": "sig_test",
                "title": "Synthetic test signal",
                "case_id": "fr-006",
                "description": "Test",
                "technique_options": ["decontextualised_source"],
                "is_canary": False,
            },
        )
    )
    return events, groups


def test_1_twenty_seven_confirmations_one_community_not_released():
    cfg = load_vigie_config()
    events, groups = _make_three_community_events((30, 10, 10))
    for idx in range(27):
        events.append(
            Event(
                t_ms=1000 + idx * 1000,
                type="confirmation",
                payload={
                    "sentinel_id": groups[0][idx],
                    "signal_id": "sig_test",
                    "action": "confirm",
                    "technique": "decontextualised_source",
                },
            )
        )

    state, _, _ = run_events(events, cfg, mode="bridging")
    st = state.signal_status["sig_test"]
    assert st.raw_confirmations == 27
    assert len(st.counted_communities) == 1
    assert st.released is False
    assert st.release_t_ms is None


def test_2_five_confirmations_three_communities_released():
    cfg = load_vigie_config()
    events, groups = _make_three_community_events((10, 10, 10))
    picks = [
        (groups[0][0], 1000),
        (groups[0][1], 2000),
        (groups[1][0], 3000),
        (groups[1][1], 4000),
        (groups[2][0], 5000),
    ]
    for sid, t_ms in picks:
        events.append(
            Event(
                t_ms=t_ms,
                type="confirmation",
                payload={
                    "sentinel_id": sid,
                    "signal_id": "sig_test",
                    "action": "confirm",
                    "technique": "decontextualised_source",
                },
            )
        )

    state, log, _ = run_events(events, cfg, mode="bridging")
    st = state.signal_status["sig_test"]
    assert st.raw_confirmations == 5
    assert len(st.counted_communities) == 3
    assert st.released is True
    assert st.time_to_release_ms == 5000 - 100
    rel_events = [e for e in log if e["type"] == "signal_released"]
    assert len(rel_events) == 1
    assert "3 survey clusters" in rel_events[0]["explain"]


def test_2b_same_second_three_communities_not_merged_and_released():
    """Confirmations from 3 communities within the same second are never merged by M2 burst."""
    cfg = load_vigie_config()
    events, groups = _make_three_community_events((10, 10, 10))

    # 2 confirmations from each of the 3 communities (6 total >= burst_n=6) within 500ms (< 1s)
    picks = [
        (groups[0][0], 5000),
        (groups[1][0], 5100),
        (groups[2][0], 5200),
        (groups[0][1], 5300),
        (groups[1][1], 5400),
        (groups[2][1], 5500),
    ]
    for sid, t_ms in picks:
        events.append(
            Event(
                t_ms=t_ms,
                type="confirmation",
                payload={
                    "sentinel_id": sid,
                    "signal_id": "sig_test",
                    "action": "confirm",
                    "technique": "decontextualised_source",
                },
            )
        )

    state, log, _ = run_events(events, cfg, mode="bridging")
    st = state.signal_status["sig_test"]
    assert state.clusters == ()
    assert not any(e["type"] == "cluster_flagged" for e in log)
    assert st.quarantined_accounts == 0
    assert len(st.counted_communities) == 3
    assert st.released is True

    # Also verify exact identical timestamp t_ms=5000 across 3 communities releases cleanly
    sim_events, sim_groups = _make_three_community_events((10, 10, 10))
    for g_idx in range(3):
        sim_events.append(
            Event(
                t_ms=5000,
                type="confirmation",
                payload={
                    "sentinel_id": sim_groups[g_idx][0],
                    "signal_id": "sig_test",
                    "action": "confirm",
                    "technique": "decontextualised_source",
                },
            )
        )
    sim_state, sim_log, _ = run_events(sim_events, cfg, mode="bridging")
    assert sim_state.clusters == ()
    assert not any(e["type"] == "cluster_flagged" for e in sim_log)
    assert sim_state.signal_status["sig_test"].released is True


def test_3_scenario_redteam_blocked_cluster_flagged_attacker_weights_penalized(tmp_path: Path):
    cfg = load_vigie_config()
    bridging, _ = run_demo(
        seed=42,
        hero_case_id="fr-006",
        config=cfg,
        out_dir=tmp_path / "exports",
        sync_viewer=False,
    )

    by_sig = {s["id"]: s for s in bridging["signals"]}
    assert by_sig["sig_hero"]["released"] is True
    assert by_sig["sig_hero"]["counted_community_count"] == 3

    # Red-team pushed 200 confirmations, stayed <= 1 community, flagged, never released
    rt = by_sig["sig_redteam"]
    assert rt["raw_confirmations"] == 200
    assert rt["counted_community_count"] <= 1
    assert rt["released"] is False
    assert rt["quarantined_accounts"] == 200
    assert rt["effective_weight"] == 1.0

    flagged = [e for e in bridging["events"] if e["type"] == "cluster_flagged"]
    assert len(flagged) >= 1
    assert any(cl["member_count"] == 200 for cl in bridging["clusters"])

    profiles = bridging["meta"]["ground_truth"]["profiles"]
    attacker_weights = [s["weight"] for s in bridging["sentinels"] if profiles[s["id"]] == "attacker"]
    honest_weights = [s["weight"] for s in bridging["sentinels"] if profiles[s["id"]] == "honest"]
    assert len(attacker_weights) == 200
    assert len(honest_weights) == 300
    assert max(attacker_weights) <= 0.1
    assert sum(attacker_weights) / len(attacker_weights) < 0.2
    assert all(w == 1.0 for w in honest_weights)

    # false_positive on canaries emits canary_rejected with explain and leaves weight unchanged
    rejected = [e for e in bridging["events"] if e["type"] == "canary_rejected"]
    expected_rejectors = (
        int(cfg["scenario"]["honest_canary_reject_groups_count"])
        * int(cfg["scenario"]["honest_canary_rejectors_per_group"])
    )
    assert len(rejected) == expected_rejectors == 12
    assert all(e["payload"]["signal_id"] == "sig_canary_1" for e in rejected)
    assert by_sig["sig_canary_1"]["released"] is False
    assert all(e.get("explain") and e["payload"]["weight"] == 1.0 for e in rejected)

    # reclassify logs signal_reclassified but does not increment raw_confirmations
    reclassified = [e for e in bridging["events"] if e["type"] == "signal_reclassified"]
    assert len(reclassified) == int(cfg["scenario"]["honest_reclassify_count"])
    assert by_sig["sig_real_1"]["raw_confirmations"] == int(cfg["scenario"]["coreg_cluster_size"])


def test_4_same_seed_produces_byte_identical_json(tmp_path: Path):
    cfg = load_vigie_config()
    dir_a = tmp_path / "run_a"
    dir_b = tmp_path / "run_b"

    run_demo(seed=42, hero_case_id="fr-006", config=cfg, out_dir=dir_a, sync_viewer=False)
    run_demo(seed=42, hero_case_id="fr-006", config=cfg, out_dir=dir_b, sync_viewer=False)

    for fname in ("demo_run.json", "demo_run_naive.json"):
        hash_a = hashlib.sha256((dir_a / fname).read_bytes()).hexdigest()
        hash_b = hashlib.sha256((dir_b / fname).read_bytes()).hexdigest()
        assert hash_a == hash_b


def test_5_honest_group_coreporting_downweighted_to_one_voice_never_excluded(tmp_path: Path):
    cfg = load_vigie_config()
    bridging, _ = run_demo(
        seed=42,
        hero_case_id="fr-006",
        config=cfg,
        out_dir=tmp_path / "exports",
        sync_viewer=False,
    )

    by_sig = {s["id"]: s for s in bridging["signals"]}
    # Honest group of 8 co-reported sig_real_1 -> capped to 1 voice (eff_w=1.0), not released alone
    s1 = by_sig["sig_real_1"]
    assert s1["raw_confirmations"] == 8
    assert s1["quarantined_accounts"] == 8
    assert s1["effective_weight"] == 1.0
    assert s1["counted_community_count"] == 1
    assert s1["released"] is False

    # Same co-reporting honest group + 2 other communities on sig_real_2 -> not excluded, releases
    s2 = by_sig["sig_real_2"]
    assert s2["raw_confirmations"] == 12
    assert s2["quarantined_accounts"] == 8
    assert s2["effective_weight"] == 5.0  # 1.0 (capped cluster) + 2*1.0 + 2*1.0
    assert s2["counted_community_count"] == 3
    assert s2["released"] is True

    # Verify per-member effective weight is scaled proportionally (> 0) and base weight remains 1.0
    honest_clusters = [c for c in bridging["clusters"] if c["member_count"] == 8]
    assert len(honest_clusters) == 1
    members = set(honest_clusters[0]["members"])
    sent_by_id = {s["id"]: s for s in bridging["sentinels"]}
    assert all(sent_by_id[m]["weight"] == 1.0 for m in members)

    # Also check compute_signal_effective_weights directly
    events, ground_truth = build_demo_scenario(cfg, seed=42, hero_case_id="fr-006")
    state, _, _ = run_events(events, cfg, mode="bridging")
    honest_cl = [c for c in state.clusters if len(c.members) == 8][0]
    eff_map, q_cnt = compute_signal_effective_weights(
        sorted(honest_cl.members),
        state.sentinels,
        state.clusters,
        float(cfg["audit"]["cluster_cap"]),
    )
    assert q_cnt == 8
    assert all(abs(w - 0.125) < 1e-9 for w in eff_map.values())


def test_6_incremental_apply_matches_batch_run():
    cfg = load_vigie_config()
    events, ground_truth = build_demo_scenario(cfg, seed=42, hero_case_id="fr-006")

    batch_state, batch_log, batch_snaps = run_events(events, cfg, mode="bridging")

    inc_state = create_initial_state(cfg, mode="bridging")
    inc_log: List[Dict[str, Any]] = []
    inc_snaps: List[Dict[str, Any]] = []
    prev_snaps: Dict[str, Dict[str, Any]] = {}
    idx = 0
    from vigie.engine import (
        SETUP_EVENT_TYPES,
        build_initial_snapshot,
        record_delta_snapshot,
    )

    for ev in events:
        inc_state, derived = apply(inc_state, ev)
        if ev.type in SETUP_EVENT_TYPES:
            continue
        inc_log.append(ev.to_dict(index=idx))
        record_delta_snapshot(inc_state, ev, idx, inc_snaps, prev_snaps)
        idx += 1
        for dev in derived:
            inc_log.append(dev.to_dict(index=idx))
            record_delta_snapshot(inc_state, dev, idx, inc_snaps, prev_snaps)
            idx += 1
    inc_state = ensure_communities(inc_state)
    inc_snaps.insert(0, build_initial_snapshot(inc_state.signals.keys()))

    assert inc_state.sentinels == batch_state.sentinels
    assert inc_state.communities == batch_state.communities
    assert inc_state.signal_status == batch_state.signal_status
    assert inc_state.clusters == batch_state.clusters
    assert inc_log == batch_log
    assert inc_snaps == batch_snaps

    doc_batch = serialize_run(batch_state, batch_log, batch_snaps, ground_truth, 42, "fr-006")
    doc_inc = serialize_run(inc_state, inc_log, inc_snaps, ground_truth, 42, "fr-006")
    assert doc_batch == doc_inc


def test_7_naive_mode_releases_redteam_signal(tmp_path: Path):
    cfg = load_vigie_config()
    _, naive = run_demo(
        seed=42,
        hero_case_id="fr-006",
        config=cfg,
        out_dir=tmp_path / "exports",
        sync_viewer=False,
    )
    by_sig = {s["id"]: s for s in naive["signals"]}
    rt = by_sig["sig_redteam"]
    assert rt["released"] is True
    assert rt["raw_confirmations"] == 200
    assert rt["time_to_release_ms"] is not None
    assert any(
        e["type"] == "signal_released" and e["payload"]["signal_id"] == "sig_redteam"
        for e in naive["events"]
    )


def test_algorithm_modules_never_read_profile_and_evidence_fallback(tmp_path: Path):
    # Ensure core algorithm modules never reference profile or ground_truth in code
    forbidden = {"profile", "profiles", "ground_truth"}
    for fname in ("engine.py", "audit.py", "communities.py", "survey_clusters.py"):
        src = (ROOT_DIR / "vigie" / fname).read_text(encoding="utf-8")
        tree = ast.parse(src)
        docstring_nodes = {
            node.body[0]
            for node in ast.walk(tree)
            if isinstance(node, (ast.Module, ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef))
            and node.body
            and isinstance(node.body[0], ast.Expr)
            and isinstance(node.body[0].value, ast.Constant)
            and isinstance(node.body[0].value.value, str)
        }
        docstring_constants = {expr.value for expr in docstring_nodes}
        for node in ast.walk(tree):
            if isinstance(node, ast.Name):
                assert node.id not in forbidden
            elif isinstance(node, ast.Attribute):
                assert node.attr not in forbidden
            elif isinstance(node, ast.Constant) and isinstance(node.value, str) and node not in docstring_constants:
                assert node.value not in forbidden

    # Ensure public sentinel & signal dicts do not expose profile or is_canary
    cfg = load_vigie_config()
    bridging, _ = run_demo(
        seed=42,
        hero_case_id="fr-006",
        config=cfg,
        out_dir=tmp_path / "exports",
        sync_viewer=False,
    )
    assert all("profile" not in s for s in bridging["sentinels"])
    assert all("is_canary" not in s for s in bridging["signals"])
    assert bridging["meta"]["synthetic"] is True
    assert bridging["meta"]["generated_at"] == cfg["simulation"]["scenario_start_iso"]
    assert len(bridging["vouch_edges"]) > 0

    # Verify fallback to viewer/public/exports/<case_id>.graph.json when exports/ is absent
    fake_root = tmp_path / "clone"
    fallback_dir = fake_root / "viewer" / "public" / "exports"
    fallback_dir.mkdir(parents=True)
    shutil.copy2(
        ROOT_DIR / "viewer" / "public" / "exports" / "fr-006.graph.json",
        fallback_dir / "fr-006.graph.json",
    )
    loaded = load_case_evidence("fr-006", root_dir=fake_root)
    assert loaded["case"]["id"] == "fr-006"


def test_8_fair_naive_comparison_releases_hero_and_redteam(tmp_path: Path):
    cfg = load_vigie_config()
    assert int(cfg["release"]["naive_threshold"]) == 12
    bridging, naive = run_demo(
        seed=42,
        hero_case_id="fr-006",
        config=cfg,
        out_dir=tmp_path / "exports",
        sync_viewer=False,
    )
    b_sig = {s["id"]: s for s in bridging["signals"]}
    n_sig = {s["id"]: s for s in naive["signals"]}

    assert n_sig["sig_hero"]["released"] is True
    assert n_sig["sig_hero"]["raw_confirmations"] == 15
    assert n_sig["sig_redteam"]["released"] is True
    assert n_sig["sig_canary_2"]["released"] is False

    assert b_sig["sig_hero"]["released"] is True
    assert b_sig["sig_hero"]["raw_confirmations"] == 15
    assert b_sig["sig_real_2"]["released"] is True
    assert b_sig["sig_redteam"]["released"] is False
    assert b_sig["sig_canary_2"]["released"] is False


def test_9_honest_sentinel_confirming_canary_drops_weight_to_0_1():
    cfg = load_vigie_config()
    events, ground_truth = build_demo_scenario(cfg, seed=42, hero_case_id="fr-006")
    base_events = [e for e in events if e.type in ("sentinel_joined", "vouch_added", "signal_submitted")]
    honest_sid = "s_0001"
    assert ground_truth["profiles"][honest_sid] == "honest"

    base_events.append(
        Event(
            t_ms=50000,
            type="confirmation",
            payload={
                "sentinel_id": honest_sid,
                "signal_id": "sig_canary_2",
                "action": "confirm",
                "technique": "decontextualised_quote",
            },
        )
    )
    state, event_log, _ = run_events(base_events, cfg, mode="bridging")
    honest_sentinel = state.sentinels[honest_sid]
    assert abs(honest_sentinel.weight - 0.1) < 1e-9
    assert len(honest_sentinel.weight_history) == 1
    assert honest_sentinel.weight_history[0]["weight"] == 0.1
    assert any(
        e["type"] == "canary_triggered" and e["payload"]["sentinel_id"] == honest_sid
        for e in event_log
    )


def test_10_demo_exports_under_400kb_and_compact_schema(tmp_path: Path):
    cfg = load_vigie_config()
    out_dir = tmp_path / "exports" / "vigie"
    viewer_dir = tmp_path / "viewer" / "public" / "vigie"
    run_demo(
        seed=42,
        hero_case_id="fr-006",
        config=cfg,
        out_dir=out_dir,
        viewer_dir=viewer_dir,
        sync_viewer=True,
    )

    for fname in ("demo_run.json", "demo_run_naive.json"):
        out_path = out_dir / fname
        view_path = viewer_dir / fname
        assert out_path.exists()
        assert view_path.exists()
        raw_bytes = out_path.read_bytes()
        assert len(raw_bytes) < 400_000
        assert raw_bytes == view_path.read_bytes()

        doc = json.loads(raw_bytes.decode("utf-8"))
        assert len(doc["sentinels"]) == 500
        assert len(doc["vouch_edges"]) > 0
        assert not any(e["type"] in ("sentinel_joined", "vouch_added") for e in doc["events"])
        assert doc["snapshots"][0]["event_index"] == -1
        assert len(doc["snapshots"][0]["signals"]) == 8
        assert all(
            1 <= len(snap["signals"]) <= 2 for snap in doc["snapshots"][1:]
        )
        honest_unchanged = [s for s in doc["sentinels"] if s["weight"] == 1.0]
        penalized = [s for s in doc["sentinels"] if s["weight"] < 1.0]
        assert len(honest_unchanged) == 300
        assert len(penalized) == 200
        assert all(len(s["weight_history"]) == 0 for s in honest_unchanged)
        assert all(len(s["weight_history"]) == 1 for s in penalized)


# --- Survey (profile) clusters -------------------------------------------------

from vigie.survey_clusters import Survey, cluster_surveys, parse_survey


def _s(city, age, work, rhythm="evening", interests=("transit", "health")):
    return {"city": city, "age_band": age, "work": work, "rhythm": rhythm, "interests": list(interests)}


def test_parse_survey_rejects_unknown_field():
    raw = _s("Lyon", "35–49", "education")
    raw["politics"] = "left"
    with pytest.raises(ValueError):
        parse_survey(raw)


def test_parse_survey_rejects_unknown_value():
    with pytest.raises(ValueError):
        parse_survey(_s("Nice", "35–49", "education"))


def test_parse_survey_requires_two_distinct_interests():
    with pytest.raises(ValueError):
        parse_survey(_s("Lyon", "35–49", "education", interests=("sport", "sport")))


def test_cluster_surveys_deterministic_with_labels():
    surveys = {}
    for i in range(4):
        surveys[f"a{i}"] = parse_survey(_s("Lyon", "35–49", "education"))
    for i in range(4):
        surveys[f"b{i}"] = parse_survey(_s("Paris", "18–24", "student", "commute", ("sport", "culture")))
    for i in range(4):
        surveys[f"c{i}"] = parse_survey(_s("Marseille", "65+", "retired", "lunch", ("food", "weather")))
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


# --- Landing voices and the matching release rule ------------------------------

from vigie.audit import land_voices, max_independent_matching
from vigie.model import FlaggedCluster

_SURVEY_A = _s("Lyon", "35–49", "education")
_SURVEY_B = _s("Paris", "18–24", "student", "commute", ("sport", "culture"))
_SURVEY_C = _s("Marseille", "65+", "retired", "lunch", ("food", "weather"))


def _with_surveys(events: List[Event], surveys: Dict[str, Dict[str, Any]]) -> List[Event]:
    out: List[Event] = []
    for ev in events:
        sid = ev.payload.get("sentinel_id") if ev.type == "sentinel_joined" else None
        if sid in surveys:
            ev = Event(t_ms=ev.t_ms, type=ev.type, payload={**ev.payload, "survey": surveys[sid]})
        out.append(ev)
    return out


def _confirm(sid: str, t_ms: int, sig: str = "sig_test") -> Event:
    return Event(
        t_ms=t_ms,
        type="confirmation",
        payload={"sentinel_id": sid, "signal_id": sig, "action": "confirm", "technique": "decontextualised_source"},
    )


def test_land_voices_flagged_cluster_lands_in_plurality():
    cl = FlaggedCluster(id="cluster_01", members=frozenset({"m1", "m2", "m3", "m4", "m5"}), reasons=("burst",))
    eff = {m: 0.2 for m in cl.members}
    sc = {"m1": "sc_02", "m2": "sc_02", "m3": "sc_01", "m4": "sc_03", "m5": "sc_04"}
    assert land_voices(eff, sc, {m: "comm_05" for m in sc}, [cl]) == {("sc_02", "cluster_01"): pytest.approx(1.0)}


def test_land_voices_tie_goes_to_lowest_id():
    cl = FlaggedCluster(id="cluster_01", members=frozenset({"m1", "m2"}), reasons=("burst",))
    out = land_voices({"m1": 0.5, "m2": 0.5}, {"m1": "sc_03", "m2": "sc_02"}, {"m1": "c", "m2": "c"}, [cl])
    assert list(out) == [("sc_02", "cluster_01")]


def test_matching_needs_separate_groups():
    assert len(max_independent_matching({("A", "g1"): 1.0, ("B", "g1"): 1.0, ("C", "g1"): 1.0}, 1.0)) == 1
    assert max_independent_matching({("A", "g1"): 1.0, ("B", "g2"): 1.0, ("C", "g3"): 1.0}, 1.0) == (
        ("A", "g1"),
        ("B", "g2"),
        ("C", "g3"),
    )


def test_matching_ignores_pairs_below_min_weight():
    assert max_independent_matching({("A", "g1"): 1.0, ("B", "g2"): 0.1, ("C", "g3"): 1.0}, 1.0) == (
        ("A", "g1"),
        ("C", "g3"),
    )


def test_three_survey_clusters_one_community_not_released():
    cfg = load_vigie_config()
    events, groups = _make_three_community_events((10, 10, 10))
    g = groups[0]
    surveys = {g[0]: _SURVEY_A, g[1]: _SURVEY_A, g[2]: _SURVEY_B, g[3]: _SURVEY_B, g[4]: _SURVEY_C, g[5]: _SURVEY_C}
    events = _with_surveys(events, surveys)
    events += [_confirm(sid, 1000 + i * 6000) for i, sid in enumerate(g[:6])]
    state, _, _ = run_events(events, cfg, mode="bridging")
    st = state.signal_status["sig_test"]
    assert st.released is False
    assert len(st.matched_pairs) == 1


def test_three_survey_clusters_three_communities_released():
    cfg = load_vigie_config()
    events, groups = _make_three_community_events((10, 10, 10))
    picks = [groups[0][0], groups[1][0], groups[2][0]]
    events = _with_surveys(events, dict(zip(picks, (_SURVEY_A, _SURVEY_B, _SURVEY_C))))
    events += [_confirm(sid, 1000 + i * 6000) for i, sid in enumerate(picks)]
    state, log, _ = run_events(events, cfg, mode="bridging")
    assert state.signal_status["sig_test"].released is True
    rel = [e for e in log if e["type"] == "signal_released"]
    assert "3 survey clusters" in rel[0]["explain"]


def test_late_joiner_gets_survey_cluster():
    cfg = load_vigie_config()
    events, groups = _make_three_community_events((10, 10, 10))
    events = _with_surveys(events, {groups[0][0]: _SURVEY_A})
    events.append(_confirm(groups[0][0], 1000))
    events.append(Event(t_ms=2000, type="sentinel_joined", payload={"sentinel_id": "late_1", "survey": _SURVEY_B}))
    events.append(Event(t_ms=2000, type="vouch_added", payload={"u": "late_1", "v": groups[1][0]}))
    events.append(_confirm("late_1", 3000))
    state, _, _ = run_events(events, cfg, mode="bridging")
    assert state.sentinels["late_1"].survey_cluster.startswith("sc_")


# --- Scenario: surveys and the tap-water story ---------------------------------


def test_11_water_twist_released_by_lyon_paris_bordeaux(tmp_path: Path):
    cfg = load_vigie_config()
    bridging, naive = run_demo(seed=42, hero_case_id="fr-006", config=cfg, out_dir=tmp_path / "e", sync_viewer=False)
    rel = [
        e
        for e in bridging["events"]
        if e["type"] == "signal_released" and e["payload"]["signal_id"] == "sig_water_twist"
    ]
    assert len(rel) == 1
    assert set(rel[0]["payload"]["community_labels"]) == {"Lyon teachers", "Paris students", "Bordeaux association"}
    assert len(set(rel[0]["payload"]["survey_clusters"])) == 3
    assert rel[0]["t_ms"] == 81000  # first Bordeaux confirmation


def test_12_attackers_spread_across_survey_clusters_still_one_voice():
    cfg = load_vigie_config()
    events, truth = build_demo_scenario(cfg, seed=42, hero_case_id="fr-006")
    state, _, _ = run_events(events, cfg, mode="bridging")
    attackers = [sid for sid, role in truth["profiles"].items() if role == "attacker"]
    attacker_clusters = {state.sentinels[a].survey_cluster for a in attackers}
    assert all(sc.startswith("sc_") for sc in attacker_clusters)
    assert len(attacker_clusters) >= 5
    st = state.signal_status["sig_redteam"]
    assert st.released is False and len(st.matched_pairs) <= 1


def test_13_exports_never_contain_survey_answers(tmp_path: Path):
    cfg = load_vigie_config()
    bridging, _ = run_demo(seed=42, hero_case_id="fr-006", config=cfg, out_dir=tmp_path / "e", sync_viewer=False)
    text = json.dumps(bridging["sentinels"]) + json.dumps(bridging["events"])
    for key in ("age_band", "rhythm", "interests", '"work"'):
        assert key not in text
    assert set(bridging["sentinels"][0]) == {"id", "community", "survey_cluster", "weight", "weight_history"}
    assert all(set(c) == {"id", "label", "size"} for c in bridging["survey_clusters"])


def test_14_release_community_labels_stay_aligned_with_communities(tmp_path: Path):
    cfg = load_vigie_config()
    bridging, _ = run_demo(seed=42, hero_case_id="fr-006", config=cfg, out_dir=tmp_path / "e", sync_viewer=False)
    labels = {c["id"]: c["label"] for c in bridging["communities"]}
    for e in bridging["events"]:
        if e["type"] == "signal_released":
            p = e["payload"]
            assert p["community_labels"] == [labels[c] for c in p["communities"]]
            assert len(p["independence_group_labels"]) == len(p["survey_clusters"]) == 3
