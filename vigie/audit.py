"""M2 self-audit: coordination detection (pairwise Jaccard + same-community burst)."""

from collections import defaultdict
from typing import Any, Dict, FrozenSet, Iterable, List, Set, Tuple

import networkx as nx

from vigie.model import FlaggedCluster, Sentinel


def detect_coordinated_clusters(
    confirmations_by_sentinel: Dict[str, FrozenSet[str]],
    signal_confirm_times: Dict[str, Tuple[Tuple[int, str], ...]],
    node_to_comm: Dict[str, str],
    audit_cfg: Dict[str, Any],
) -> List[FlaggedCluster]:
    """Detect coordinated account clusters via:
      (a) pairwise Jaccard >= jaccard_threshold with >= min_shared_signals in common, OR
      (b) >= burst_n confirmations on the same signal within burst_window_s from the
          SAME detected community.
    """
    jaccard_threshold = float(audit_cfg["jaccard_threshold"])
    min_shared = int(audit_cfg["min_shared_signals"])
    burst_n = int(audit_cfg["burst_n"])
    burst_window_ms = int(round(float(audit_cfg["burst_window_s"]) * 1000))

    pair_reasons: Dict[Tuple[str, str], Set[str]] = defaultdict(set)

    def _add_pair(a: str, b: str, reason: str) -> None:
        if a == b:
            return
        pair = (a, b) if a < b else (b, a)
        pair_reasons[pair].add(reason)

    # (a) Pairwise Jaccard over sentinels with at least min_shared confirmed signals
    eligible = {
        sid: sigs
        for sid, sigs in confirmations_by_sentinel.items()
        if len(sigs) >= min_shared
    }
    if len(eligible) >= 2:
        by_signal: Dict[str, List[str]] = defaultdict(list)
        for sid in sorted(eligible):
            for sig_id in eligible[sid]:
                by_signal[sig_id].append(sid)

        for u in sorted(eligible):
            u_sigs = eligible[u]
            shared_counts: Dict[str, int] = defaultdict(int)
            for sig_id in u_sigs:
                for v in by_signal[sig_id]:
                    if v > u:
                        shared_counts[v] += 1
            for v, inter in shared_counts.items():
                if inter < min_shared:
                    continue
                union = len(u_sigs) + len(eligible[v]) - inter
                if union > 0 and (inter / union) >= jaccard_threshold:
                    _add_pair(u, v, "jaccard")

    # (b) Same-community temporal burst per signal (cross-community confirmations never merge)
    for sig_id in sorted(signal_confirm_times):
        entries = signal_confirm_times[sig_id]
        by_comm: Dict[str, List[Tuple[int, str]]] = defaultdict(list)
        for t_ms, sid in entries:
            comm_key = node_to_comm.get(sid) or f"singleton:{sid}"
            by_comm[comm_key].append((t_ms, sid))

        for comm_key in sorted(by_comm):
            comm_entries = sorted(by_comm[comm_key], key=lambda item: (item[0], item[1]))
            if len(comm_entries) < burst_n:
                continue

            left = 0
            window_counts: Dict[str, int] = defaultdict(int)
            prev_in_burst = False

            for right, (t_right, sid_right) in enumerate(comm_entries):
                window_counts[sid_right] += 1
                while t_right - comm_entries[left][0] > burst_window_ms:
                    sid_left = comm_entries[left][1]
                    window_counts[sid_left] -= 1
                    if window_counts[sid_left] <= 0:
                        del window_counts[sid_left]
                    left += 1

                if len(window_counts) >= burst_n:
                    if not prev_in_burst:
                        win_sids = [comm_entries[i][1] for i in range(left, right + 1)]
                        for idx in range(len(win_sids) - 1):
                            _add_pair(win_sids[idx], win_sids[idx + 1], "burst")
                    else:
                        _add_pair(comm_entries[right - 1][1], sid_right, "burst")
                    prev_in_burst = True
                else:
                    prev_in_burst = False

    if not pair_reasons:
        return []

    coord_graph = nx.Graph()
    for u, v in sorted(pair_reasons):
        coord_graph.add_edge(u, v)

    components = sorted(
        (frozenset(comp) for comp in nx.connected_components(coord_graph) if len(comp) >= 2),
        key=lambda comp: min(comp),
    )

    clusters: List[FlaggedCluster] = []
    for idx, members in enumerate(components, start=1):
        reasons: Set[str] = set()
        for (u, v), edge_reasons in pair_reasons.items():
            if u in members and v in members:
                reasons.update(edge_reasons)
        clusters.append(
            FlaggedCluster(
                id=f"cluster_{idx:02d}",
                members=members,
                reasons=tuple(sorted(reasons)),
            )
        )
    return clusters


def compute_signal_effective_weights(
    confirmer_ids: Iterable[str],
    sentinels: Dict[str, Sentinel],
    clusters: Iterable[FlaggedCluster],
    cluster_cap: float,
) -> Tuple[Dict[str, float], int]:
    """Compute per-sentinel effective weight on one signal without mutating base weights.

    A flagged cluster's combined contribution on a signal is capped at `cluster_cap`
    via proportional scaling: min(1.0, cluster_cap / sum_cluster_weights).
    """
    member_to_cluster: Dict[str, FlaggedCluster] = {}
    for cl in clusters:
        for sid in cl.members:
            member_to_cluster[sid] = cl

    by_cluster: Dict[str, List[str]] = defaultdict(list)
    eff_weights: Dict[str, float] = {}

    for sid in confirmer_ids:
        base_w = sentinels[sid].weight
        cl = member_to_cluster.get(sid)
        if cl is None:
            eff_weights[sid] = base_w
        else:
            by_cluster[cl.id].append(sid)

    quarantined_count = 0
    cap = float(cluster_cap)
    for members in by_cluster.values():
        quarantined_count += len(members)
        sum_w = sum(sentinels[sid].weight for sid in members)
        scale = min(1.0, cap / sum_w) if sum_w > 0.0 else 1.0
        for sid in members:
            eff_weights[sid] = sentinels[sid].weight * scale

    return eff_weights, quarantined_count


def land_voices(
    eff_weights: Dict[str, float],
    survey_cluster_of: Dict[str, str],
    community_of: Dict[str, str],
    clusters: Iterable[FlaggedCluster],
) -> Dict[Tuple[str, str], float]:
    """Land each voice on one signal in a (survey cluster, independence group) pair.

    An unflagged confirmer lands in (its survey cluster, its invite community). A flagged
    coordinated cluster lands its whole (already capped) voice in one pair: the survey
    cluster most of its confirming members belong to (ties: lowest id), with the cluster
    itself as the independence group. Claiming many different surveys buys nothing.
    """
    member_to_cluster: Dict[str, str] = {}
    for cl in clusters:
        for sid in cl.members:
            member_to_cluster[sid] = cl.id

    landed: Dict[Tuple[str, str], float] = defaultdict(float)
    flagged: Dict[str, List[str]] = defaultdict(list)
    for sid in sorted(eff_weights):
        cl_id = member_to_cluster.get(sid)
        if cl_id is None:
            landed[(survey_cluster_of[sid], community_of[sid])] += eff_weights[sid]
        else:
            flagged[cl_id].append(sid)

    for cl_id in sorted(flagged):
        members = flagged[cl_id]
        counts: Dict[str, int] = defaultdict(int)
        for sid in members:
            counts[survey_cluster_of[sid]] += 1
        home = min(counts, key=lambda sc: (-counts[sc], sc))
        landed[(home, cl_id)] += sum(eff_weights[sid] for sid in members)
    return dict(landed)


def max_independent_matching(
    landed: Dict[Tuple[str, str], float],
    min_weight: float,
) -> Tuple[Tuple[str, str], ...]:
    """Largest set of eligible pairs using each survey cluster and each group at most once."""
    eligible = sorted(pair for pair, w in landed.items() if w + 1e-9 >= min_weight)
    if not eligible:
        return ()
    graph = nx.Graph()
    tops = sorted({("s", sc) for sc, _ in eligible})
    graph.add_nodes_from(tops)
    graph.add_nodes_from(sorted({("g", g) for _, g in eligible}))
    graph.add_edges_from((("s", sc), ("g", g)) for sc, g in eligible)
    matching = nx.bipartite.hopcroft_karp_matching(graph, top_nodes=tops)
    return tuple(sorted((node[1], matching[node][1]) for node in tops if node in matching))
