"""Lazy deterministic community detection on the sentinel vouch graph (M1)."""

from typing import Any, Dict, Iterable, Tuple

import networkx as nx

from vigie.model import VouchEdge


def detect_communities(
    sentinel_ids: Iterable[str],
    vouch_edges: Iterable[VouchEdge],
    chapter_anchors: Dict[str, str],
    resolution: float,
    seed: int,
) -> Tuple[Dict[str, str], Dict[str, Dict[str, Any]]]:
    """Run Louvain community detection on the vouch graph.

    Never reads any ground-truth profile metadata. All node/edge insertions and
    output community IDs are deterministically sorted.
    """
    sorted_ids = sorted(sentinel_ids)
    if not sorted_ids:
        return {}, {}

    graph = nx.Graph()
    graph.add_nodes_from(sorted_ids)
    unique_edges = sorted(
        {(min(e.u, e.v), max(e.u, e.v)) for e in vouch_edges if e.u != e.v}
    )
    graph.add_edges_from(unique_edges)

    raw_comms = nx.community.louvain_communities(
        graph, resolution=float(resolution), seed=int(seed)
    )
    ordered_comms = sorted((sorted(c) for c in raw_comms), key=lambda members: members[0])

    node_to_comm: Dict[str, str] = {}
    communities_meta: Dict[str, Dict[str, Any]] = {}
    unanchored_idx = 0

    for idx, members in enumerate(ordered_comms, start=1):
        comm_id = f"comm_{idx:02d}"
        anchor_hits = [sid for sid in members if sid in chapter_anchors]
        if anchor_hits:
            label = chapter_anchors[anchor_hits[0]]
        else:
            unanchored_idx += 1
            label = f"Unanchored cluster #{unanchored_idx}"

        communities_meta[comm_id] = {
            "id": comm_id,
            "label": label,
            "size": len(members),
            "members": members,
        }
        for sid in members:
            node_to_comm[sid] = comm_id

    return node_to_comm, communities_meta
