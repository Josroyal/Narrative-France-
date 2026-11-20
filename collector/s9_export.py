"""Step 9: Prune, pseudonymise, and export exports/<case_id>.graph.json."""

import json
import math
from pathlib import Path
import sqlite3
from typing import Any, Dict, List, Optional, Set, Tuple

from collector import load_config, resolve_path
from collector.db import get_case, get_case_posts
from collector.timeutil import normalize


def engagement_score(metrics: Dict[str, Any]) -> float:
    """Compute E = 3*quotes + 2*retweets + likes."""
    return (
        3.0 * float(metrics.get("quotes") or 0)
        + 2.0 * float(metrics.get("retweets") or 0)
        + float(metrics.get("likes") or 0)
    )


def _lane_for_post(p: Dict[str, Any]) -> str:
    if p["platform"] == "web":
        return "press"
    if p["platform"] == "telegram":
        return "telegram"
    return "x"


def _title_for_post(p: Dict[str, Any]) -> str:
    text = (p.get("text") or "").strip()
    if not text:
        return "Deleted or unavailable"
    first_line = text.splitlines()[0].strip()
    if len(first_line) > 140:
        return first_line[:139].rstrip() + "…"
    return first_line


def export_case(
    conn: sqlite3.Connection,
    case_id: str,
    exports_dir: Optional[Path] = None,
) -> Dict[str, Any]:
    """Build and write exports/<case_id>.graph.json, returning the graph dict."""
    cfg = load_config()
    if exports_dir is None:
        exports_dir = resolve_path(cfg["paths"]["exports_dir"])
    exports_dir.mkdir(parents=True, exist_ok=True)

    case = get_case(conn, case_id)
    if not case:
        raise ValueError(f"Case {case_id!r} not found")

    posts = get_case_posts(conn, case_id)
    edges_rows = [
        dict(r)
        for r in conn.execute("SELECT * FROM edges WHERE case_id = ?", (case_id,)).fetchall()
    ]
    actors_rows = {
        r["actor_id"]: dict(r)
        for r in conn.execute("SELECT * FROM actors").fetchall()
    }

    seed_id = f"x:{case['seed_tweet_id']}"
    by_id: Dict[str, Dict[str, Any]] = {p["post_id"]: p for p in posts}

    # Determine keep set per §8 (always keep web sources, telegram posts, seed, backward chain)
    keep_ids: Set[str] = set()
    for p in posts:
        if p["platform"] in ("web", "telegram"):
            keep_ids.add(p["post_id"])
        elif p["post_id"] == seed_id:
            keep_ids.add(p["post_id"])
        elif p.get("discovered_by") == "backward":
            keep_ids.add(p["post_id"])

    # Tweets quoted by others
    quoted_sources: Set[str] = {e["source_id"] for e in edges_rows if e["edge_type"] == "QUOTES"}
    keep_ids.update(quoted_sources)

    # Bridge nodes: earliest post linking each source
    bridge_ids: Set[str] = set()
    cites_by_source: Dict[str, List[Dict[str, Any]]] = {}
    for e in edges_rows:
        if e["edge_type"] == "CITES_SOURCE":
            cites_by_source.setdefault(e["source_id"], []).append(e)
    for src_id, elist in cites_by_source.items():
        valid_targets = [by_id[e["target_id"]] for e in elist if e["target_id"] in by_id]
        valid_targets.sort(key=lambda x: (x.get("created_ms") is None, x.get("created_ms") or 0))
        if valid_targets:
            bridge_ids.add(valid_targets[0]["post_id"])
            keep_ids.add(valid_targets[0]["post_id"])

    # Top 25 by engagement score
    top_k = int(cfg["export"]["top_engagement_keep"])
    scored = []
    for p in posts:
        if p["post_id"] in keep_ids or p["platform"] == "web":
            continue
        metrics = json.loads(p.get("metrics_json") or "{}")
        scored.append((engagement_score(metrics), p["post_id"]))
    scored.sort(key=lambda x: x[0], reverse=True)
    for _, pid in scored[:top_k]:
        keep_ids.add(pid)

    # Earliest X node on the actual backward/seed chain -> patient_zero_x
    x_chain = [
        by_id[pid]
        for pid in keep_ids
        if pid in by_id
        and by_id[pid]["platform"] == "x"
        and by_id[pid].get("discovered_by") in ("seed", "backward")
        and by_id[pid].get("created_ms") is not None
    ]
    x_chain.sort(key=lambda x: x["created_ms"])
    patient_zero_x_id = x_chain[0]["post_id"] if x_chain else None

    # Stable pseudonymisation per case for private accounts (<10k followers)
    alias_map: Dict[str, str] = {}
    alias_counter = 1

    def _author_label(p: Dict[str, Any]) -> str:
        nonlocal alias_counter
        aid = p.get("actor_id")
        if not aid or aid not in actors_rows:
            return "Unknown"
        actor = actors_rows[aid]
        if actor.get("is_media_or_public"):
            return actor.get("handle") or actor.get("display_name") or aid
        if aid not in alias_map:
            alias_map[aid] = f"Compte X #{alias_counter}"
            alias_counter += 1
        return alias_map[aid]

    def _role_for(p: Dict[str, Any]) -> str:
        pid = p["post_id"]
        if p["platform"] == "web":
            return "origin"
        if pid == seed_id:
            return "seed"
        if pid == patient_zero_x_id:
            return "patient_zero_x"
        if pid in bridge_ids:
            return "bridge"
        if p.get("discovered_by") == "forward_reply":
            return "reply"
        return "amplifier"

    def _kind_for(p: Dict[str, Any]) -> str:
        metrics = json.loads(p.get("metrics_json") or "{}")
        if metrics.get("status") == "missing" or (p["platform"] == "x" and not p.get("text") and p.get("created_ms") is None):
            return "missing"
        if p["platform"] == "web":
            return "source"
        return "post"

    nodes: List[Dict[str, Any]] = []
    for p in posts:
        if p["post_id"] not in keep_ids:
            continue
        metrics = json.loads(p.get("metrics_json") or "{}")
        clean_metrics = {
            "likes": int(metrics.get("likes") or 0),
            "retweets": int(metrics.get("retweets") or 0),
            "quotes": int(metrics.get("quotes") or 0),
            "replies": int(metrics.get("replies") or 0),
            "views": int(metrics.get("views") or 0),
        }
        img_rel = None
        if p.get("media_local_path"):
            img_rel = f"media/{Path(p['media_local_path']).name}"

        nodes.append(
            {
                "id": p["post_id"],
                "kind": _kind_for(p),
                "platform": p["platform"],
                "lane": _lane_for_post(p),
                "time_iso": p.get("created_iso"),
                "created_ms": p.get("created_ms"),
                "title": _title_for_post(p),
                "text": p.get("text") or "",
                "author": _author_label(p),
                "metrics": clean_metrics,
                "image": img_rel,
                "url": p.get("url"),
                "has_note": bool(p.get("has_community_note")),
                "discovery_order": int(p.get("discovery_order") or 0),
                "role": _role_for(p),
            }
        )

    # Collapse pruned nodes into one echo node per kept parent
    kept_edges: List[Dict[str, Any]] = []
    pruned_by_parent: Dict[Tuple[str, str], List[Dict[str, Any]]] = {}

    for e in edges_rows:
        src, tgt = e["source_id"], e["target_id"]
        if src in keep_ids and tgt in keep_ids:
            tgt_metrics = json.loads(by_id[tgt].get("metrics_json") or "{}") if tgt in by_id else {}
            w = 1.5 + 1.1 * math.log(1.0 + max(0.0, engagement_score(tgt_metrics)))
            kept_edges.append(
                {
                    "id": e["edge_id"],
                    "source": src,
                    "target": tgt,
                    "type": e["edge_type"],
                    "delta_t_ms": e["delta_t_ms"],
                    "confidence": e["confidence"],
                    "weight": round(w, 3),
                }
            )
        elif src in keep_ids and tgt not in keep_ids and tgt in by_id:
            kind_bucket = "replies" if e["edge_type"] == "REPLIES_TO" else "shares"
            pruned_by_parent.setdefault((src, kind_bucket), []).append(by_id[tgt])

    for (parent_id, bucket), children in pruned_by_parent.items():
        echo_id = f"echo:{parent_id}:{bucket}"
        times = [c["created_ms"] for c in children if c.get("created_ms") is not None]
        latest_ms = max(times) if times else by_id[parent_id].get("created_ms")
        latest_iso = normalize(latest_ms)[1] if latest_ms is not None else None
        parent_ms = by_id[parent_id].get("created_ms")
        delta_t = (latest_ms - parent_ms) if (latest_ms is not None and parent_ms is not None) else None

        nodes.append(
            {
                "id": echo_id,
                "kind": "echo",
                "platform": by_id[parent_id]["platform"],
                "lane": _lane_for_post(by_id[parent_id]),
                "time_iso": latest_iso,
                "created_ms": latest_ms,
                "title": f"+{len(children)} {bucket}",
                "text": f"+{len(children)} {bucket}",
                "author": "Aggregated",
                "metrics": {"likes": 0, "retweets": 0, "quotes": 0, "replies": len(children), "views": 0},
                "image": None,
                "url": None,
                "has_note": False,
                "discovery_order": 9999,
                "role": "echo",
            }
        )
        kept_edges.append(
            {
                "id": f"ECHO:{parent_id}->{echo_id}",
                "source": parent_id,
                "target": echo_id,
                "type": "REPLIES_TO" if bucket == "replies" else "CITES_SOURCE",
                "delta_t_ms": delta_t,
                "confidence": 1.0,
                "weight": 1.5,
            }
        )

    # Build assembly animation events:
    # seed first -> backward chain -> sources -> forward branches sorted by time
    node_by_id = {n["id"]: n for n in nodes}
    ordered_nodes: List[str] = []

    if seed_id in node_by_id:
        ordered_nodes.append(seed_id)

    backward_nodes = [
        n for n in nodes
        if n["id"] != seed_id and n["id"] in by_id and by_id[n["id"]].get("discovered_by") == "backward"
    ]
    backward_nodes.sort(key=lambda n: n.get("discovery_order") or 0)
    ordered_nodes.extend(n["id"] for n in backward_nodes)

    source_nodes = [n for n in nodes if n["kind"] == "source" and n["id"] not in ordered_nodes]
    source_nodes.sort(key=lambda n: (n.get("created_ms") is None, n.get("created_ms") or 0))
    ordered_nodes.extend(n["id"] for n in source_nodes)

    remaining = [n for n in nodes if n["id"] not in ordered_nodes]
    remaining.sort(key=lambda n: (n.get("created_ms") is None, n.get("created_ms") or 0, n.get("discovery_order") or 0))
    ordered_nodes.extend(n["id"] for n in remaining)

    events: List[Dict[str, Any]] = []
    added_nodes: Set[str] = set()
    added_edges: Set[str] = set()
    t = 0

    for nid in ordered_nodes:
        events.append({"t": t, "op": "add_node", "id": nid})
        added_nodes.add(nid)
        t += 1
        for e in kept_edges:
            if e["id"] not in added_edges and e["source"] in added_nodes and e["target"] in added_nodes:
                events.append({"t": t, "op": "add_edge", "id": e["id"]})
                added_edges.add(e["id"])
                t += 1

    note_created_iso = normalize(case["note_created_ms"])[1] if case.get("note_created_ms") else None
    note_shown_iso = normalize(case["note_first_shown_ms"])[1] if case.get("note_first_shown_ms") else None

    graph = {
        "case": {
            "id": case["case_id"],
            "title": case.get("title") or case["case_id"],
            "note": {
                "text": case.get("note_text") or "",
                "created_iso": note_created_iso,
                "first_shown_iso": note_shown_iso,
            },
        },
        "nodes": nodes,
        "edges": kept_edges,
        "events": events,
    }

    out_path = exports_dir / f"{case_id}.graph.json"
    out_path.write_text(json.dumps(graph, ensure_ascii=False, indent=2), encoding="utf-8")
    return graph
