"""Pure incremental Vigie scoring engine (M1 + M2 + M3 + naive comparison mode)."""

from collections import defaultdict
from dataclasses import dataclass, replace
from typing import Any, Dict, FrozenSet, Iterable, List, Literal, Optional, Tuple

from vigie.audit import (
    compute_signal_effective_weights,
    detect_coordinated_clusters,
    land_voices,
    max_independent_matching,
)
from vigie.communities import detect_communities
from vigie.model import (
    Confirmation,
    Event,
    FlaggedCluster,
    Sentinel,
    Signal,
    SignalStatus,
    VouchEdge,
)
from vigie.survey_clusters import Survey, cluster_surveys, parse_survey

EngineMode = Literal["bridging", "naive"]

SETUP_EVENT_TYPES = frozenset({"sentinel_joined", "vouch_added"})

SNAPSHOT_EVENT_TYPES = frozenset(
    {
        "confirmation",
        "canary_triggered",
        "canary_rejected",
        "signal_reclassified",
        "cluster_flagged",
        "signal_released",
    }
)


@dataclass(frozen=True)
class EngineState:
    config: Dict[str, Any]
    mode: EngineMode
    sentinels: Dict[str, Sentinel]
    chapter_anchors: Dict[str, str]
    vouch_edges: Tuple[VouchEdge, ...]
    communities: Dict[str, Dict[str, Any]]
    communities_dirty: bool
    signals: Dict[str, Signal]
    signal_status: Dict[str, SignalStatus]
    confirmations: Tuple[Confirmation, ...]
    confirmed_by_sentinel: Dict[str, FrozenSet[str]]
    confirmed_by_signal: Dict[str, Tuple[Tuple[int, str], ...]]
    clusters: Tuple[FlaggedCluster, ...]
    reported_clusters: Tuple[Tuple[FrozenSet[str], FrozenSet[str]], ...]
    surveys: Dict[str, Survey]
    survey_clusters: Dict[str, Dict[str, Any]]
    surveys_dirty: bool


def create_initial_state(config: Dict[str, Any], mode: EngineMode = "bridging") -> EngineState:
    if mode not in ("bridging", "naive"):
        raise ValueError(f"Unsupported engine mode: {mode!r}")
    return EngineState(
        config=config,
        mode=mode,
        sentinels={},
        chapter_anchors={},
        vouch_edges=(),
        communities={},
        communities_dirty=False,
        signals={},
        signal_status={},
        confirmations=(),
        confirmed_by_sentinel={},
        confirmed_by_signal={},
        clusters=(),
        reported_clusters=(),
        surveys={},
        survey_clusters={},
        surveys_dirty=False,
    )


def ensure_communities(state: EngineState) -> EngineState:
    """Recompute Louvain communities lazily when vouch graph changed since last score."""
    if not state.communities_dirty:
        return state

    comm_cfg = state.config["communities"]
    node_to_comm, comm_meta = detect_communities(
        sentinel_ids=state.sentinels.keys(),
        vouch_edges=state.vouch_edges,
        chapter_anchors=state.chapter_anchors,
        resolution=float(comm_cfg["louvain_resolution"]),
        seed=int(comm_cfg["louvain_seed"]),
    )
    updated_sentinels = {
        sid: replace(s, community=node_to_comm.get(sid))
        for sid, s in state.sentinels.items()
    }
    return replace(
        state,
        sentinels=updated_sentinels,
        communities=comm_meta,
        communities_dirty=False,
    )


def ensure_survey_clusters(state: EngineState) -> EngineState:
    """Recompute survey clusters lazily when a sentinel joined since the last score.

    Sentinels without a survey are their own cluster of one (`solo:<id>`).
    """
    if not state.surveys_dirty:
        return state
    survey_cfg = state.config["surveys"]
    node_to_sc, sc_meta = cluster_surveys(
        state.surveys,
        k=int(survey_cfg["k_clusters"]),
        max_iter=int(survey_cfg["max_iter"]),
    )
    updated_sentinels = {
        sid: replace(s, survey_cluster=node_to_sc.get(sid, f"solo:{sid}"))
        for sid, s in state.sentinels.items()
    }
    return replace(
        state,
        sentinels=updated_sentinels,
        survey_clusters=sc_meta,
        surveys_dirty=False,
    )


def _group_label(state: EngineState, group_id: str) -> str:
    """Readable label of an independence group: its invite community, or for a flagged
    coordinated cluster the community most of its members belong to."""
    comm_id = group_id
    for cl in state.clusters:
        if cl.id == group_id:
            counts: Dict[str, int] = defaultdict(int)
            for sid in cl.members:
                counts[state.sentinels[sid].community or f"singleton:{sid}"] += 1
            comm_id = min(counts, key=lambda c: (-counts[c], c))
            break
    return state.communities[comm_id]["label"] if comm_id in state.communities else comm_id


def _score_signals_and_releases(
    state: EngineState,
    t_ms: int,
) -> Tuple[Dict[str, SignalStatus], List[Event]]:
    """Recompute SignalStatus for every signal and emit any newly triggered signal_released events."""
    audit_cfg = state.config["audit"]
    release_cfg = state.config["release"]
    cluster_cap = float(audit_cfg["cluster_cap"])
    min_comm_weight = float(release_cfg["min_community_weight"])
    k_comms = int(release_cfg["k_communities"])
    naive_threshold = int(release_cfg["naive_threshold"])

    new_statuses: Dict[str, SignalStatus] = dict(state.signal_status)
    release_events: List[Event] = []

    for sig_id in sorted(state.signals):
        sig = state.signals[sig_id]
        entries = state.confirmed_by_signal.get(sig_id, ())
        if not entries:
            continue

        confirmer_ids = [sid for _, sid in entries]
        eff_map, quarantined_cnt = compute_signal_effective_weights(
            confirmer_ids=confirmer_ids,
            sentinels=state.sentinels,
            clusters=state.clusters,
            cluster_cap=cluster_cap,
        )

        comm_weights: Dict[str, float] = defaultdict(float)
        for sid, eff_w in eff_map.items():
            comm_id = state.sentinels[sid].community or f"singleton:{sid}"
            comm_weights[comm_id] += eff_w

        counted_comms = tuple(
            sorted(
                cid
                for cid, w in comm_weights.items()
                if w + 1e-9 >= min_comm_weight
            )
        )
        landed = land_voices(
            eff_weights=eff_map,
            survey_cluster_of={
                sid: state.sentinels[sid].survey_cluster or f"solo:{sid}" for sid in eff_map
            },
            community_of={
                sid: state.sentinels[sid].community or f"singleton:{sid}" for sid in eff_map
            },
            clusters=state.clusters,
        )
        matched_pairs = max_independent_matching(landed, min_comm_weight)
        raw_cnt = len(confirmer_ids)
        total_eff_w = round(sum(eff_map.values()), 6)
        prev = new_statuses.get(sig_id, SignalStatus())

        released = prev.released
        release_t_ms = prev.release_t_ms
        time_to_release_ms = prev.time_to_release_ms

        if not sig.is_canary and not released:
            if state.mode == "bridging" and len(matched_pairs) >= k_comms:
                released = True
                release_t_ms = t_ms
                time_to_release_ms = t_ms - sig.submitted_t_ms
                comm_labels = [
                    state.communities[cid]["label"] if cid in state.communities else cid
                    for cid in counted_comms
                ]
                group_labels = [_group_label(state, g) for _, g in matched_pairs]
                sc_labels = [
                    state.survey_clusters[sc]["label"] if sc in state.survey_clusters else sc
                    for sc, _ in matched_pairs
                ]
                release_events.append(
                    Event(
                        t_ms=t_ms,
                        type="signal_released",
                        payload={
                            "signal_id": sig_id,
                            "mode": "bridging",
                            "counted_communities": len(counted_comms),
                            "communities": list(counted_comms),
                            "community_labels": comm_labels,
                            "survey_clusters": [sc for sc, _ in matched_pairs],
                            "survey_cluster_labels": sc_labels,
                            "independence_groups": [g for _, g in matched_pairs],
                            "independence_group_labels": group_labels,
                            "effective_weight": total_eff_w,
                            "raw_confirmations": raw_cnt,
                            "time_to_release_ms": time_to_release_ms,
                        },
                        explain=(
                            f"released: {len(matched_pairs)} survey clusters "
                            f"({', '.join(sc_labels)}) through {len(matched_pairs)} separate groups "
                            f"({', '.join(group_labels)}) (>={min_comm_weight:.1f}, k={k_comms})"
                        ),
                    )
                )
            elif state.mode == "naive" and raw_cnt >= naive_threshold:
                released = True
                release_t_ms = t_ms
                time_to_release_ms = t_ms - sig.submitted_t_ms
                release_events.append(
                    Event(
                        t_ms=t_ms,
                        type="signal_released",
                        payload={
                            "signal_id": sig_id,
                            "mode": "naive",
                            "raw_confirmations": raw_cnt,
                            "counted_communities": len(counted_comms),
                            "communities": list(counted_comms),
                            "effective_weight": total_eff_w,
                            "time_to_release_ms": time_to_release_ms,
                        },
                        explain=(
                            f"released (naive mode): raw confirmations ({raw_cnt}) "
                            f"reached threshold ({naive_threshold}) across "
                            f"{len(counted_comms)} community/communities"
                        ),
                    )
                )

        new_statuses[sig_id] = SignalStatus(
            released=released,
            release_t_ms=release_t_ms,
            time_to_release_ms=time_to_release_ms,
            raw_confirmations=raw_cnt,
            effective_weight=total_eff_w,
            counted_communities=counted_comms,
            quarantined_accounts=quarantined_cnt,
            matched_pairs=matched_pairs,
        )

    return new_statuses, release_events


def apply(state: EngineState, event: Event) -> Tuple[EngineState, List[Event]]:
    """Pure incremental state transition function: apply(state, event) -> (new_state, derived_events)."""
    etype = event.type
    p = event.payload

    if etype == "sentinel_joined":
        sid = str(p["sentinel_id"])
        init_w = float(state.config["weights"]["initial_weight"])
        sentinel = Sentinel(
            id=sid,
            weight=init_w,
            community=None,
            weight_history=(),
        )
        new_sentinels = dict(state.sentinels)
        new_sentinels[sid] = sentinel
        new_anchors = dict(state.chapter_anchors)
        if p.get("chapter_label"):
            new_anchors[sid] = str(p["chapter_label"])
        new_surveys = state.surveys
        if p.get("survey") is not None:
            new_surveys = dict(state.surveys)
            new_surveys[sid] = parse_survey(p["survey"])
        return (
            replace(
                state,
                sentinels=new_sentinels,
                chapter_anchors=new_anchors,
                communities_dirty=True,
                surveys=new_surveys,
                surveys_dirty=True,
            ),
            [],
        )

    if etype == "vouch_added":
        edge = VouchEdge(u=str(p["u"]), v=str(p["v"]), t_ms=event.t_ms)
        return (
            replace(
                state,
                vouch_edges=state.vouch_edges + (edge,),
                communities_dirty=True,
            ),
            [],
        )

    if etype == "signal_submitted":
        sig = Signal(
            id=str(p["signal_id"]),
            title=str(p["title"]),
            case_id=p.get("case_id"),
            description=str(p.get("description") or ""),
            technique_options=tuple(p.get("technique_options") or ()),
            is_canary=bool(p.get("is_canary", False)),
            submitted_t_ms=event.t_ms,
        )
        new_signals = dict(state.signals)
        new_signals[sig.id] = sig
        new_statuses = dict(state.signal_status)
        new_statuses[sig.id] = SignalStatus()
        return (
            replace(state, signals=new_signals, signal_status=new_statuses),
            [],
        )

    if etype != "confirmation":
        raise ValueError(f"Unsupported event type: {etype!r}")

    # Lazy Louvain and survey-cluster updates before scoring a confirmation
    state = ensure_survey_clusters(ensure_communities(state))

    sid = str(p["sentinel_id"])
    sig_id = str(p["signal_id"])
    if sid not in state.sentinels:
        raise ValueError(f"Unknown sentinel {sid!r}")
    if sig_id not in state.signals:
        raise ValueError(f"Unknown signal {sig_id!r}")

    conf = Confirmation(
        sentinel_id=sid,
        signal_id=sig_id,
        t_ms=event.t_ms,
        action=p["action"],
        technique=p.get("technique"),
    )
    new_confirmations = state.confirmations + (conf,)
    sig = state.signals[sig_id]
    sentinel = state.sentinels[sid]
    derived: List[Event] = []

    if conf.action == "false_positive":
        if sig.is_canary:
            derived.append(
                Event(
                    t_ms=event.t_ms,
                    type="canary_rejected",
                    payload={
                        "sentinel_id": sid,
                        "signal_id": sig_id,
                        "weight": round(sentinel.weight, 6),
                    },
                    explain=(
                        f"Sentinel {sid} flagged decoy canary {sig_id} as false_positive; "
                        f"base weight unchanged at {sentinel.weight:.2f}."
                    ),
                )
            )
        return replace(state, confirmations=new_confirmations), derived

    if conf.action == "reclassify":
        derived.append(
            Event(
                t_ms=event.t_ms,
                type="signal_reclassified",
                payload={
                    "sentinel_id": sid,
                    "signal_id": sig_id,
                    "technique": conf.technique,
                },
                explain=(
                    f"Sentinel {sid} proposed technique '{conf.technique}' on {sig_id} "
                    f"(logged; not counted toward release)."
                ),
            )
        )
        return replace(state, confirmations=new_confirmations), derived

    # action == "confirm": ignore duplicate confirmation from the same sentinel on the same signal
    existing_sigs = state.confirmed_by_sentinel.get(sid, frozenset())
    if sig_id in existing_sigs:
        return state, []

    new_by_sentinel = dict(state.confirmed_by_sentinel)
    new_by_sentinel[sid] = existing_sigs | {sig_id}

    new_by_signal = dict(state.confirmed_by_signal)
    new_by_signal[sig_id] = new_by_signal.get(sig_id, ()) + ((event.t_ms, sid),)

    # M3: Canaries mutate base sentinel.weight
    new_sentinels = dict(state.sentinels)
    if sig.is_canary:
        w_cfg = state.config["weights"]
        penalty = float(w_cfg["canary_penalty"])
        floor = float(w_cfg["weight_floor"])
        old_w = sentinel.weight
        new_w = max(floor, old_w * penalty)
        new_hist = sentinel.weight_history
        if abs(new_w - old_w) > 1e-12:
            new_hist = new_hist + (
                {
                    "t_ms": event.t_ms,
                    "weight": round(new_w, 6),
                    "reason": f"confirmed_canary:{sig_id}",
                },
            )
        new_sentinels[sid] = replace(sentinel, weight=new_w, weight_history=new_hist)
        derived.append(
            Event(
                t_ms=event.t_ms,
                type="canary_triggered",
                payload={
                    "sentinel_id": sid,
                    "signal_id": sig_id,
                    "old_weight": round(old_w, 6),
                    "new_weight": round(new_w, 6),
                },
                explain=(
                    f"Canary {sig_id} confirmed by {sid}: weight penalized from "
                    f"{old_w:.2f} to {new_w:.2f}."
                ),
            )
        )

    # M2: Self-audit coordination detection (never mutates base sentinel.weight)
    node_to_comm = {
        s_id: (s_obj.community or f"singleton:{s_id}")
        for s_id, s_obj in new_sentinels.items()
    }
    clusters = detect_coordinated_clusters(
        confirmations_by_sentinel=new_by_sentinel,
        signal_confirm_times=new_by_signal,
        node_to_comm=node_to_comm,
        audit_cfg=state.config["audit"],
    )

    cluster_cap = float(state.config["audit"]["cluster_cap"])
    updated_reported: List[Tuple[FrozenSet[str], FrozenSet[str]]] = list(state.reported_clusters)
    for cl in clusters:
        matched_indices = [
            idx for idx, (pm, _) in enumerate(updated_reported) if pm & cl.members
        ]
        cl_reasons = frozenset(cl.reasons)
        already_covered = (
            len(matched_indices) == 1
            and cl_reasons.issubset(updated_reported[matched_indices[0]][1])
        )
        if already_covered:
            idx0 = matched_indices[0]
            updated_reported[idx0] = (cl.members, updated_reported[idx0][1])
        else:
            for idx in reversed(matched_indices):
                updated_reported.pop(idx)
            updated_reported.append((cl.members, cl_reasons))
            derived.append(
                Event(
                    t_ms=event.t_ms,
                    type="cluster_flagged",
                    payload={
                        "cluster_id": cl.id,
                        "member_count": len(cl.members),
                        "members": sorted(cl.members),
                        "reasons": list(cl.reasons),
                        "signal_id": sig_id,
                    },
                    explain=(
                        f"Coordinated cluster {cl.id} flagged ({len(cl.members)} accounts, "
                        f"reasons: {', '.join(cl.reasons)}); combined effective weight capped at {cluster_cap:.2f}."
                    ),
                )
            )

    intermediate_state = replace(
        state,
        sentinels=new_sentinels,
        confirmations=new_confirmations,
        confirmed_by_sentinel=new_by_sentinel,
        confirmed_by_signal=new_by_signal,
        clusters=tuple(clusters),
        reported_clusters=tuple(updated_reported),
    )

    new_statuses, release_events = _score_signals_and_releases(intermediate_state, event.t_ms)
    derived.extend(release_events)

    final_state = replace(intermediate_state, signal_status=new_statuses)
    return final_state, derived


def _signal_status_dict(st: SignalStatus) -> Dict[str, Any]:
    return {
        "raw_confirmations": st.raw_confirmations,
        "counted_communities": len(st.counted_communities),
        "effective_weight": st.effective_weight,
        "released": st.released,
        "quarantined_accounts": st.quarantined_accounts,
        "matched_pairs": len(st.matched_pairs),
    }


def build_initial_snapshot(signal_ids: Iterable[str]) -> Dict[str, Any]:
    """Capture the baseline zeroed snapshot across all registered signals."""
    zero = _signal_status_dict(SignalStatus())
    return {
        "event_index": -1,
        "t_ms": 0,
        "signals": {sig_id: dict(zero) for sig_id in sorted(set(signal_ids))},
    }


def build_snapshot(
    state: EngineState,
    event_index: int,
    t_ms: int,
    signal_ids: Optional[Iterable[str]] = None,
) -> Dict[str, Any]:
    """Capture per-signal metrics snapshot for an event."""
    target_ids = sorted(state.signals) if signal_ids is None else sorted(set(signal_ids))
    signals_snap: Dict[str, Dict[str, Any]] = {}
    for sig_id in target_ids:
        if sig_id not in state.signals:
            continue
        st = state.signal_status.get(sig_id, SignalStatus())
        signals_snap[sig_id] = _signal_status_dict(st)
    return {
        "event_index": event_index,
        "t_ms": t_ms,
        "signals": signals_snap,
    }


def record_delta_snapshot(
    state: EngineState,
    event: Event,
    event_index: int,
    snapshots: List[Dict[str, Any]],
    prev_snaps: Dict[str, Dict[str, Any]],
) -> None:
    """Append a delta snapshot containing only signals whose metrics changed."""
    if event.type not in SNAPSHOT_EVENT_TYPES:
        return
    changed_ids = set()
    zero = _signal_status_dict(SignalStatus())
    for sid in sorted(state.signals):
        cur = _signal_status_dict(state.signal_status.get(sid, SignalStatus()))
        if prev_snaps.get(sid, zero) != cur:
            changed_ids.add(sid)
        prev_snaps[sid] = cur
    if changed_ids:
        snapshots.append(
            build_snapshot(
                state,
                event_index=event_index,
                t_ms=event.t_ms,
                signal_ids=changed_ids,
            )
        )


def run_events(
    events: Iterable[Event],
    config: Dict[str, Any],
    mode: EngineMode = "bridging",
) -> Tuple[EngineState, List[Dict[str, Any]], List[Dict[str, Any]]]:
    """Run a sequence of events through apply(), returning (final_state, event_log, snapshots)."""
    state = create_initial_state(config, mode=mode)
    event_log: List[Dict[str, Any]] = []
    snapshots: List[Dict[str, Any]] = []
    prev_snaps: Dict[str, Dict[str, Any]] = {}
    idx = 0

    for ev in events:
        state, derived = apply(state, ev)
        if ev.type in SETUP_EVENT_TYPES:
            continue
        event_log.append(ev.to_dict(index=idx))
        record_delta_snapshot(state, ev, idx, snapshots, prev_snaps)
        idx += 1

        for dev in derived:
            event_log.append(dev.to_dict(index=idx))
            record_delta_snapshot(state, dev, idx, snapshots, prev_snaps)
            idx += 1

    state = ensure_survey_clusters(ensure_communities(state))
    snapshots.insert(0, build_initial_snapshot(state.signals.keys()))
    return state, event_log, snapshots
