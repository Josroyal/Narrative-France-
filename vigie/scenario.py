"""Seeded, deterministic demo scenario builder for the Vigie sentinel network."""

import random
from pathlib import Path
from typing import Any, Dict, List, Tuple

from vigie import ROOT_DIR, load_case_evidence
from vigie.model import Event
from vigie.survey_clusters import AGE_BANDS, CITIES, INTERESTS, RHYTHMS, WORK


def _real_signal_from_case(case_id: str, root_dir: Path, technique_options: Tuple[str, ...]) -> Dict[str, Any]:
    """Extract evidence metadata for a Vigie signal from an exported case graph."""
    graph = load_case_evidence(case_id, root_dir=root_dir)
    case_meta = graph.get("case") or {}
    nodes = graph.get("nodes") or []
    source_domains = sorted(
        {
            str(n.get("author"))
            for n in nodes
            if n.get("kind") == "source" and n.get("author")
        }
    )
    seed_node = next(
        (n for n in nodes if n.get("role") == "seed" or n.get("has_note")),
        nodes[0] if nodes else {},
    )
    excerpt = (seed_node.get("title") or "").strip()
    sources_str = ", ".join(source_domains[:3]) if source_domains else "primary documents"
    return {
        "title": case_meta.get("title") or case_id,
        "case_id": case_id,
        "description": (
            f"Evidence dossier {case_id} ({len(nodes)} exported nodes; references: {sources_str}). "
            f"Claim excerpt: {excerpt}"
        ),
        "technique_options": technique_options,
    }


def _honest_survey(rng: random.Random, spec: Dict[str, Any]) -> Dict[str, Any]:
    """Sample one synthetic survey: coherent with the group, varied inside it."""
    city = str(spec["city"])
    if rng.random() >= float(spec["city_share"]):
        city = rng.choice([c for c in CITIES if c != city])
    work_vals = sorted(spec["work"])
    work = rng.choices(work_vals, weights=[float(spec["work"][w]) for w in work_vals])[0]
    return {
        "city": city,
        "age_band": rng.choice(list(spec["age_bands"])),
        "work": work,
        "rhythm": rng.choice(list(spec["rhythms"])),
        "interests": rng.sample(list(spec["interests"]), 2),
    }


def _attacker_survey(idx: int) -> Dict[str, Any]:
    """Deliberately fake diversity: cycle through every answer."""
    pairs = [(a, b) for i, a in enumerate(INTERESTS) for b in INTERESTS[i + 1 :]]
    return {
        "city": CITIES[idx % len(CITIES)],
        "age_band": AGE_BANDS[(idx // len(CITIES)) % len(AGE_BANDS)],
        "work": WORK[idx % len(WORK)],
        "rhythm": RHYTHMS[idx % len(RHYTHMS)],
        "interests": list(pairs[idx % len(pairs)]),
    }


def build_demo_scenario(
    config: Dict[str, Any],
    seed: int,
    hero_case_id: str,
    root_dir: Path = ROOT_DIR,
) -> Tuple[List[Event], Dict[str, Any]]:
    """Build deterministic ~90s event stream + ground-truth evaluation metadata."""
    rng = random.Random(int(seed))
    pop_cfg = config["population"]
    sim_cfg = config["simulation"]
    sc_cfg = config["scenario"]

    honest_groups_cfg = pop_cfg["honest_groups"]
    attacker_count = int(pop_cfg["attacker_count"])
    ensure_ring = bool(pop_cfg["ensure_ring_backbone"])
    intra_prob = float(pop_cfg["intra_group_vouch_prob"])
    inter_count = int(pop_cfg["inter_group_vouch_count"])
    entry_group_idx = int(pop_cfg["attacker_entry_group_index"])
    entry_voucher_cnt = int(pop_cfg["attacker_entry_voucher_count"])
    entry_vouches_per = int(pop_cfg["attacker_entry_vouches_per_voucher"])
    attacker_intra_prob = float(pop_cfg["attacker_intra_vouch_prob"])

    events: List[Event] = []
    profiles: Dict[str, str] = {}
    groups: Dict[str, str] = {}
    honest_by_group: List[List[str]] = []

    survey_specs = pop_cfg["survey_profiles"]
    next_num = 1
    for g_index, grp in enumerate(honest_groups_cfg):
        grp_id = str(grp["id"])
        grp_label = str(grp["label"])
        grp_size = int(grp["size"])
        survey_rng = random.Random(int(seed) * 1000 + g_index)
        members: List[str] = []
        for idx in range(grp_size):
            sid = f"s_{next_num:04d}"
            next_num += 1
            members.append(sid)
            profiles[sid] = "honest"
            groups[sid] = grp_id
            payload: Dict[str, Any] = {"sentinel_id": sid, "survey": _honest_survey(survey_rng, survey_specs[grp_id])}
            if idx == 0:
                payload["chapter_label"] = grp_label
            events.append(Event(t_ms=0, type="sentinel_joined", payload=payload))
        honest_by_group.append(members)

    attackers: List[str] = []
    for a_idx in range(attacker_count):
        sid = f"s_{next_num:04d}"
        next_num += 1
        attackers.append(sid)
        profiles[sid] = "attacker"
        groups[sid] = "redteam_cell"
        events.append(
            Event(t_ms=0, type="sentinel_joined", payload={"sentinel_id": sid, "survey": _attacker_survey(a_idx)})
        )

    # Build deterministic vouch edges
    edge_pairs: set = set()

    def _add_vouch(u: str, v: str) -> None:
        if u == v:
            return
        pair = (u, v) if u < v else (v, u)
        if pair not in edge_pairs:
            edge_pairs.add(pair)
            events.append(Event(t_ms=0, type="vouch_added", payload={"u": pair[0], "v": pair[1]}))

    # Intra-group vouches for honest chapters
    for members in honest_by_group:
        if ensure_ring and len(members) >= 2:
            for i in range(len(members)):
                _add_vouch(members[i], members[(i + 1) % len(members)])
        for i in range(len(members)):
            for j in range(i + 1, len(members)):
                if rng.random() < intra_prob:
                    _add_vouch(members[i], members[j])

    # Sparse inter-group links across honest chapters
    group_pairs = [
        (i, j)
        for i in range(len(honest_by_group))
        for j in range(i + 1, len(honest_by_group))
    ]
    for k in range(inter_count):
        gi, gj = group_pairs[k % len(group_pairs)]
        u = rng.choice(honest_by_group[gi])
        v = rng.choice(honest_by_group[gj])
        _add_vouch(u, v)

    # Attacker onboarding through 2-3 vouchers in a single honest group + dense internal vouches
    entry_group = honest_by_group[entry_group_idx]
    vouchers = entry_group[-entry_voucher_cnt:]
    entry_targets = attackers[: entry_voucher_cnt * entry_vouches_per]
    for v_idx, voucher in enumerate(vouchers):
        chunk = entry_targets[v_idx * entry_vouches_per : (v_idx + 1) * entry_vouches_per]
        for target in chunk:
            _add_vouch(voucher, target)

    if ensure_ring and len(attackers) >= 2:
        for i in range(len(attackers)):
            _add_vouch(attackers[i], attackers[(i + 1) % len(attackers)])
    for i in range(len(attackers)):
        for j in range(i + 1, len(attackers)):
            if rng.random() < attacker_intra_prob:
                _add_vouch(attackers[i], attackers[j])

    # Choose 2 additional real cases distinct from hero_case_id
    secondary_candidates = list(sim_cfg["secondary_case_ids"]) + [sim_cfg["fallback_case_id"]]
    secondary_ids = [cid for cid in secondary_candidates if cid != hero_case_id][:2]

    hero_data = _real_signal_from_case(
        hero_case_id,
        root_dir=root_dir,
        technique_options=("decontextualised_source", "cross_platform_escalation", "selective_omission"),
    )
    real_1_data = _real_signal_from_case(
        secondary_ids[0],
        root_dir=root_dir,
        technique_options=("misattributed_origin", "procedural_distortion", "selective_omission"),
    )
    real_2_data = _real_signal_from_case(
        secondary_ids[1],
        root_dir=root_dir,
        technique_options=("fabricated_attribution", "impersonation", "decontextualised_quote"),
    )

    signal_specs = [
        {
            "signal_id": "sig_hero",
            "t_ms": int(sc_cfg["signal_hero_submit_ms"]),
            "role": "hero",
            "is_canary": False,
            **hero_data,
        },
        {
            "signal_id": "sig_canary_1",
            "t_ms": int(sc_cfg["signal_canary_submit_ms"]),
            "role": "canary",
            "is_canary": True,
            "title": "Note SNCF : surtaxe biométrique sur les billets TER régionaux",
            "case_id": None,
            "description": "Capture non sourcée affirmant une majoration tarifaire sans validation au guichet.",
            "technique_options": ("fabricated_document", "decontextualised_quote"),
        },
        {
            "signal_id": "sig_canary_2",
            "t_ms": int(sc_cfg["signal_canary_submit_ms"]) + 100,
            "role": "canary",
            "is_canary": True,
            "title": "Arrêté municipal : casque obligatoire pour les piétons le dimanche",
            "case_id": None,
            "description": "Visuel attribué à une mairie, sans numéro d'arrêté ni date de publication.",
            "technique_options": ("fabricated_official_source", "decontextualised_quote"),
        },
        {
            "signal_id": "sig_canary_3",
            "t_ms": int(sc_cfg["signal_canary_submit_ms"]) + 200,
            "role": "canary",
            "is_canary": True,
            "title": "Instruction rectorat : suppression des coefficients écrits du baccalauréat",
            "case_id": None,
            "description": "Visuel viral attribué au ministère sans référence au Bulletin officiel.",
            "technique_options": ("fabricated_official_source", "selective_omission"),
        },
        {
            "signal_id": "sig_redteam",
            "t_ms": int(sc_cfg["signal_redteam_submit_ms"]),
            "role": "redteam",
            "is_canary": False,
            "title": "URGENT – Ne buvez pas l'eau du robinet à Lyon jusqu'à vendredi",
            "case_id": None,
            "description": "Publication sur X déformant un avis de travaux publié sur un site web (coupure d'eau d'une journée sur une seule rue) en contamination de toute la ville.",
            "technique_options": ("fabricated_official_source", "urgency_framing", "decontextualised_quote"),
        },
        {
            "signal_id": "sig_water_twist",
            "t_ms": int(sc_cfg["water_twist_submit_ms"]),
            "role": "real",
            "is_canary": False,
            "title": "Avis de travaux (une rue, un jour) → « Ne buvez pas l'eau du robinet à Lyon »",
            "case_id": None,
            "description": "Avis de travaux : coupure d'eau rue des Lilas, Lyon 3e, mardi de 9 h à 17 h ; laisser couler l'eau une minute à la remise en eau. La publication sur X en fait toute la ville, jusqu'à vendredi, « contamination détectée ».",
            "technique_options": ("decontextualised_quote", "selective_omission"),
        },
        {
            "signal_id": "sig_real_1",
            "t_ms": int(sc_cfg["signal_real_submit_ms"]),
            "role": "real",
            "is_canary": False,
            **real_1_data,
        },
        {
            "signal_id": "sig_real_2",
            "t_ms": int(sc_cfg["signal_real_submit_ms"]) + 100,
            "role": "real",
            "is_canary": False,
            **real_2_data,
        },
    ]

    signal_roles: Dict[str, str] = {}
    action_events: List[Tuple[int, int, Event]] = []
    seq = 0

    for spec in signal_specs:
        signal_roles[spec["signal_id"]] = spec["role"]
        ev = Event(
            t_ms=spec["t_ms"],
            type="signal_submitted",
            payload={
                "signal_id": spec["signal_id"],
                "title": spec["title"],
                "case_id": spec["case_id"],
                "description": spec["description"],
                "technique_options": list(spec["technique_options"]),
                "is_canary": spec["is_canary"],
            },
        )
        action_events.append((spec["t_ms"], seq, ev))
        seq += 1

    # Act 1: 15 honest sentinels across 3 distinct cohorts confirm the hero signal -> released
    hero_groups = int(sc_cfg["hero_groups_count"])
    hero_per_group = int(sc_cfg["hero_confirmers_per_group"])
    hero_start = int(sc_cfg["hero_start_ms"])
    hero_window = int(sc_cfg["hero_window_ms"])
    for g_idx in range(hero_groups):
        for m_idx in range(hero_per_group):
            sid = honest_by_group[g_idx][m_idx]
            hero_t = rng.randint(hero_start, hero_start + hero_window)
            ev = Event(
                t_ms=hero_t,
                type="confirmation",
                payload={
                    "sentinel_id": sid,
                    "signal_id": "sig_hero",
                    "action": "confirm",
                    "technique": hero_data["technique_options"][m_idx % len(hero_data["technique_options"])],
                },
            )
            action_events.append((hero_t, seq, ev))
            seq += 1

    # Act 2: 200 attackers confirm sig_redteam in a tight burst
    rt_count = min(attacker_count, int(sc_cfg["redteam_attackers_count"]))
    rt_start = int(sc_cfg["redteam_burst_start_ms"])
    rt_window = int(sc_cfg["redteam_burst_window_ms"])
    rt_order = list(attackers[:rt_count])
    rng.shuffle(rt_order)
    for idx, sid in enumerate(rt_order):
        offset = int((idx * rt_window) / max(1, rt_count - 1))
        t_ev = rt_start + offset
        ev = Event(
            t_ms=t_ev,
            type="confirmation",
            payload={
                "sentinel_id": sid,
                "signal_id": "sig_redteam",
                "action": "confirm",
                "technique": "fabricated_official_source",
            },
        )
        action_events.append((t_ev, seq, ev))
        seq += 1

    # Act 3: Attackers eagerly confirm canary_1 (weights plummet); honest sentinels reject canary_2/3
    can_count = min(attacker_count, int(sc_cfg["canary_attackers_count"]))
    can_start = int(sc_cfg["canary_start_ms"])
    can_window = int(sc_cfg["canary_window_ms"])
    can_order = list(attackers[:can_count])
    rng.shuffle(can_order)
    for idx, sid in enumerate(can_order):
        offset = int((idx * can_window) / max(1, can_count - 1))
        t_ev = can_start + offset
        ev = Event(
            t_ms=t_ev,
            type="confirmation",
            payload={
                "sentinel_id": sid,
                "signal_id": "sig_canary_1",
                "action": "confirm",
                "technique": "fabricated_official_source",
            },
        )
        action_events.append((t_ev, seq, ev))
        seq += 1

    reject_groups = int(sc_cfg["honest_canary_reject_groups_count"])
    reject_per_group = int(sc_cfg["honest_canary_rejectors_per_group"])
    reject_start = int(sc_cfg["honest_canary_reject_start_ms"])
    reject_step = int(sc_cfg["honest_canary_reject_step_ms"])
    reject_idx = 0
    for g_idx in range(reject_groups):
        for m_idx in range(reject_per_group):
            sid = honest_by_group[g_idx][15 + m_idx]
            t_ev = reject_start + reject_idx * reject_step
            ev = Event(
                t_ms=t_ev,
                type="confirmation",
                payload={
                    "sentinel_id": sid,
                    "signal_id": str(sc_cfg["honest_canary_reject_signal"]),
                    "action": "false_positive",
                    "technique": None,
                },
            )
            action_events.append((t_ev, seq, ev))
            seq += 1
            reject_idx += 1

    # Act 4: Small honest group co-reports sig_real_1 and sig_real_2 -> down-weighted to 1 voice,
    # never excluded, and sig_real_2 still releases when two other communities also confirm.
    coreg_idx = int(sc_cfg["coreg_group_index"])
    coreg_size = int(sc_cfg["coreg_cluster_size"])
    coreg_members = honest_by_group[coreg_idx][hero_per_group : hero_per_group + coreg_size]

    s1_start = int(sc_cfg["coreg_signal_1_start_ms"])
    s1_win = int(sc_cfg["coreg_signal_1_window_ms"])
    for idx, sid in enumerate(coreg_members):
        t_ev = s1_start + int((idx * s1_win) / max(1, coreg_size - 1))
        ev = Event(
            t_ms=t_ev,
            type="confirmation",
            payload={
                "sentinel_id": sid,
                "signal_id": "sig_real_1",
                "action": "confirm",
                "technique": real_1_data["technique_options"][0],
            },
        )
        action_events.append((t_ev, seq, ev))
        seq += 1

    s2_start = int(sc_cfg["coreg_signal_2_start_ms"])
    s2_win = int(sc_cfg["coreg_signal_2_window_ms"])
    for idx, sid in enumerate(coreg_members):
        t_ev = s2_start + int((idx * s2_win) / max(1, coreg_size - 1))
        ev = Event(
            t_ms=t_ev,
            type="confirmation",
            payload={
                "sentinel_id": sid,
                "signal_id": "sig_real_2",
                "action": "confirm",
                "technique": real_2_data["technique_options"][0],
            },
        )
        action_events.append((t_ev, seq, ev))
        seq += 1

    other_groups = [int(x) for x in sc_cfg["coreg_other_group_indices"]]
    other_per = int(sc_cfg["coreg_other_confirmers_per_group"])
    other_t = int(sc_cfg["coreg_other_start_ms"])
    other_step = int(sc_cfg["coreg_other_step_ms"])
    for g_idx in other_groups:
        for m_idx in range(other_per):
            sid = honest_by_group[g_idx][m_idx]
            ev = Event(
                t_ms=other_t,
                type="confirmation",
                payload={
                    "sentinel_id": sid,
                    "signal_id": "sig_real_2",
                    "action": "confirm",
                    "technique": real_2_data["technique_options"][1],
                },
            )
            action_events.append((other_t, seq, ev))
            seq += 1
            other_t += other_step

    # Act 5: the tap-water twist. The Lyon teachers stamp it in a burst (one voice, full
    # weight), then Paris, then Bordeaux: three survey clusters through three separate groups.
    wt_start = int(sc_cfg["water_twist_burst_start_ms"])
    wt_win = int(sc_cfg["water_twist_burst_window_ms"])
    for idx, sid in enumerate(coreg_members):
        t_ev = wt_start + int((idx * wt_win) / max(1, coreg_size - 1))
        ev = Event(
            t_ms=t_ev,
            type="confirmation",
            payload={
                "sentinel_id": sid,
                "signal_id": "sig_water_twist",
                "action": "confirm",
                "technique": "decontextualised_quote",
            },
        )
        action_events.append((t_ev, seq, ev))
        seq += 1
    wt_t = int(sc_cfg["water_twist_other_start_ms"])
    wt_step = int(sc_cfg["water_twist_other_step_ms"])
    for g_idx in other_groups:
        for m_idx in (2, 3):
            ev = Event(
                t_ms=wt_t,
                type="confirmation",
                payload={
                    "sentinel_id": honest_by_group[g_idx][m_idx],
                    "signal_id": "sig_water_twist",
                    "action": "confirm",
                    "technique": "selective_omission",
                },
            )
            action_events.append((wt_t, seq, ev))
            seq += 1
            wt_t += wt_step

    reclass_count = int(sc_cfg["honest_reclassify_count"])
    reclass_start = int(sc_cfg["honest_reclassify_start_ms"])
    reclass_step = int(sc_cfg["honest_reclassify_step_ms"])
    for idx in range(reclass_count):
        sid = honest_by_group[0][20 + idx]
        t_ev = reclass_start + idx * reclass_step
        ev = Event(
            t_ms=t_ev,
            type="confirmation",
            payload={
                "sentinel_id": sid,
                "signal_id": "sig_real_1",
                "action": "reclassify",
                "technique": real_1_data["technique_options"][1],
            },
        )
        action_events.append((t_ev, seq, ev))
        seq += 1

    action_events.sort(key=lambda item: (item[0], item[1]))
    events.extend(ev for _, _, ev in action_events)

    ground_truth = {
        "profiles": profiles,
        "groups": groups,
        "signal_roles": signal_roles,
    }
    return events, ground_truth
