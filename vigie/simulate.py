"""Deterministic Vigie simulator and CLI (`python -m vigie.simulate --seed 42 --hero fr-006`)."""

import argparse
import json
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from vigie import ROOT_DIR, load_vigie_config
from vigie.engine import EngineState, run_events
from vigie.model import SignalStatus
from vigie.scenario import build_demo_scenario


def serialize_run(
    state: EngineState,
    event_log: List[Dict[str, Any]],
    snapshots: List[Dict[str, Any]],
    ground_truth: Dict[str, Any],
    seed: int,
    hero_case_id: str,
) -> Dict[str, Any]:
    """Serialize an EngineState run into the deterministic Vigie output JSON schema."""
    sentinels_out = [
        state.sentinels[sid].to_public_dict()
        for sid in sorted(state.sentinels)
    ]
    vouch_edges_out = sorted([e.u, e.v] for e in state.vouch_edges)
    communities_out = [
        state.communities[cid] for cid in sorted(state.communities)
    ]

    signals_out = []
    for sig_id in sorted(state.signals):
        sig = state.signals[sig_id]
        st = state.signal_status.get(sig_id, SignalStatus())
        entry = sig.to_public_dict()
        entry.update(
            {
                "released": st.released,
                "release_t_ms": st.release_t_ms,
                "time_to_release_ms": st.time_to_release_ms,
                "raw_confirmations": st.raw_confirmations,
                "effective_weight": st.effective_weight,
                "counted_communities": list(st.counted_communities),
                "counted_community_count": len(st.counted_communities),
                "quarantined_accounts": st.quarantined_accounts,
                "matched_pair_count": len(st.matched_pairs),
            }
        )
        signals_out.append(entry)

    clusters_out = [
        {
            "id": cl.id,
            "member_count": len(cl.members),
            "members": sorted(cl.members),
            "reasons": list(cl.reasons),
        }
        for cl in state.clusters
    ]

    return {
        "meta": {
            "seed": int(seed),
            "hero_case_id": hero_case_id,
            "mode": state.mode,
            "synthetic": True,
            "generated_at": str(state.config["simulation"]["scenario_start_iso"]),
            "config": state.config,
            "ground_truth": ground_truth,
        },
        "sentinels": sentinels_out,
        "vouch_edges": vouch_edges_out,
        "communities": communities_out,
        "survey_clusters": [state.survey_clusters[cid] for cid in sorted(state.survey_clusters)],
        "signals": signals_out,
        "clusters": clusters_out,
        "events": event_log,
        "snapshots": snapshots,
    }


def run_demo(
    seed: Optional[int] = None,
    hero_case_id: Optional[str] = None,
    config: Optional[Dict[str, Any]] = None,
    root_dir: Path = ROOT_DIR,
    out_dir: Optional[Path] = None,
    viewer_dir: Optional[Path] = None,
    sync_viewer: bool = True,
) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    """Run the scripted demo in both bridging and naive modes and write JSON outputs."""
    cfg = config or load_vigie_config()
    eff_seed = int(cfg["simulation"]["default_seed"] if seed is None else seed)
    eff_hero = str(hero_case_id or cfg["simulation"]["default_hero_case_id"])

    events, ground_truth = build_demo_scenario(
        cfg, seed=eff_seed, hero_case_id=eff_hero, root_dir=root_dir
    )

    state_bridging, log_bridging, snaps_bridging = run_events(events, cfg, mode="bridging")
    state_naive, log_naive, snaps_naive = run_events(events, cfg, mode="naive")

    bridging_doc = serialize_run(
        state_bridging, log_bridging, snaps_bridging, ground_truth, eff_seed, eff_hero
    )
    naive_doc = serialize_run(
        state_naive, log_naive, snaps_naive, ground_truth, eff_seed, eff_hero
    )

    target_out = out_dir or (root_dir / cfg["paths"]["exports_dir"])
    target_out.mkdir(parents=True, exist_ok=True)
    bridging_text = json.dumps(bridging_doc, ensure_ascii=False, separators=(",", ":"))
    naive_text = json.dumps(naive_doc, ensure_ascii=False, separators=(",", ":"))

    (target_out / "demo_run.json").write_text(bridging_text, encoding="utf-8")
    (target_out / "demo_run_naive.json").write_text(naive_text, encoding="utf-8")

    if sync_viewer:
        target_viewer = viewer_dir or (root_dir / cfg["paths"]["viewer_dir"])
        target_viewer.mkdir(parents=True, exist_ok=True)
        (target_viewer / "demo_run.json").write_text(bridging_text, encoding="utf-8")
        (target_viewer / "demo_run_naive.json").write_text(naive_text, encoding="utf-8")

    return bridging_doc, naive_doc


def format_run_summary(bridging_doc: Dict[str, Any], naive_doc: Dict[str, Any]) -> str:
    """Format a readable CLI summary comparing bridging and naive runs."""
    lines = [
        f"Vigie Demo Summary (seed={bridging_doc['meta']['seed']}, hero={bridging_doc['meta']['hero_case_id']})",
        f"Communities detected: {len(bridging_doc['communities'])} | Sentinels: {len(bridging_doc['sentinels'])}",
        "",
        "Signals (bridging vs naive):",
    ]
    naive_by_id = {s["id"]: s for s in naive_doc["signals"]}
    roles = bridging_doc["meta"]["ground_truth"]["signal_roles"]

    for sig in bridging_doc["signals"]:
        sid = sig["id"]
        ns = naive_by_id[sid]
        b_rel = f"released @{sig['time_to_release_ms']}ms" if sig["released"] else "NOT released"
        n_rel = f"released @{ns['time_to_release_ms']}ms" if ns["released"] else "NOT released"
        lines.append(
            f"  - {sid} [{roles.get(sid, 'unknown')}]: "
            f"raw={sig['raw_confirmations']}, communities={sig['counted_community_count']}, "
            f"eff_w={sig['effective_weight']:.2f} | bridging: {b_rel} | naive: {n_rel}"
        )

    lines.append("")
    lines.append(f"Flagged clusters (bridging): {len(bridging_doc['clusters'])}")
    for cl in bridging_doc["clusters"]:
        lines.append(
            f"  - {cl['id']}: members={cl['member_count']}, reasons={','.join(cl['reasons'])}"
        )

    profiles = bridging_doc["meta"]["ground_truth"]["profiles"]
    by_profile: Dict[str, List[float]] = {"honest": [], "attacker": []}
    for s in bridging_doc["sentinels"]:
        prof = profiles.get(s["id"])
        if prof in by_profile:
            by_profile[prof].append(float(s["weight"]))

    lines.append("")
    lines.append("Mean weight per profile (bridging):")
    for prof in ("honest", "attacker"):
        vals = by_profile[prof]
        mean_w = sum(vals) / len(vals) if vals else 0.0
        lines.append(f"  - {prof} (n={len(vals)}): mean_weight={mean_w:.4f}")

    return "\n".join(lines)


def main() -> None:
    cfg = load_vigie_config()
    parser = argparse.ArgumentParser(description="Run deterministic Vigie sentinel-network simulation")
    parser.add_argument("--seed", type=int, default=int(cfg["simulation"]["default_seed"]))
    parser.add_argument("--hero", default=str(cfg["simulation"]["default_hero_case_id"]))
    args = parser.parse_args()

    bridging_doc, naive_doc = run_demo(seed=args.seed, hero_case_id=args.hero, config=cfg)
    print(format_run_summary(bridging_doc, naive_doc))


if __name__ == "__main__":
    main()
