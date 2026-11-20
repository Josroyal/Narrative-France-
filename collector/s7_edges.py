"""Step 7: Idempotent structural edge builder for a case."""

import json
import sqlite3
from typing import Any, Dict, List, Optional

from collector.db import get_case, get_case_posts, upsert_edge
from collector.s6_telegram import extract_telegram_msg_refs
from collector.urls import canonicalize, is_social_url, web_post_id


def build_edges(conn: sqlite3.Connection, case_id: str) -> Dict[str, Any]:
    """Delete and rebuild all structural edges for a case.

    Returns summary dict: {"edges_count": int, "anomalies": List[str]}.
    """
    case = get_case(conn, case_id)
    if not case:
        raise ValueError(f"Case {case_id!r} not found")

    conn.execute("DELETE FROM edges WHERE case_id = ?", (case_id,))
    conn.commit()

    posts = get_case_posts(conn, case_id)
    by_id: Dict[str, Dict[str, Any]] = {p["post_id"]: p for p in posts}
    anomalies: List[str] = []
    seen_edges = set()

    def _add_edge(
        source_id: str,
        target_id: str,
        edge_type: str,
        evidence: str,
    ) -> None:
        if source_id not in by_id or target_id not in by_id:
            return
        if source_id == target_id:
            return
        edge_id = f"{edge_type}:{source_id}->{target_id}"
        if edge_id in seen_edges:
            return

        src = by_id[source_id]
        tgt = by_id[target_id]
        delta_t: Optional[int] = None
        if src.get("created_ms") is not None and tgt.get("created_ms") is not None:
            delta_t = int(tgt["created_ms"]) - int(src["created_ms"])
            if delta_t < 0:
                msg = f"Causal order anomaly on {edge_id}: delta_t_ms={delta_t}"
                if edge_type in ("REPLIES_TO", "QUOTES"):
                    anomalies.append(msg + " (kept)")
                else:
                    anomalies.append(msg + " (dropped)")
                    return

        seen_edges.add(edge_id)
        upsert_edge(
            conn,
            {
                "edge_id": edge_id,
                "case_id": case_id,
                "source_id": source_id,
                "target_id": target_id,
                "edge_type": edge_type,
                "delta_t_ms": delta_t,
                "confidence": 1.0,
                "evidence": evidence,
            },
        )

    # 1. Post-level structural edges
    for p in posts:
        pid = p["post_id"]
        if p.get("quoted_id"):
            _add_edge(p["quoted_id"], pid, "QUOTES", "quoted_id field")
        if p.get("reply_to_id"):
            _add_edge(p["reply_to_id"], pid, "REPLIES_TO", "reply_to_id field")

        if p["platform"] != "web":
            outbound = json.loads(p.get("outbound_urls_json") or "[]")
            for u in outbound:
                cu = canonicalize(u, unwrap=False)
                if cu and not is_social_url(cu):
                    art_id = web_post_id(cu)
                    _add_edge(art_id, pid, "CITES_SOURCE", f"outbound url match: {cu}")
            for ch, mid in extract_telegram_msg_refs(outbound):
                _add_edge(f"tg:{ch}/{mid}", pid, "CITES_SOURCE", f"direct telegram url: t.me/{ch}/{mid}")

        if p["platform"] == "telegram":
            metrics = json.loads(p.get("metrics_json") or "{}")
            fwd_from = metrics.get("forwarded_from")
            if fwd_from:
                # Link from earliest post by that channel/name if present in case
                fwd_lower = str(fwd_from).lower()
                for cand in posts:
                    if cand["post_id"] == pid or cand["platform"] != "telegram":
                        continue
                    if (cand.get("actor_id") or "").lower().endswith(fwd_lower):
                        _add_edge(cand["post_id"], pid, "FORWARDED", f"forwarded_from: {fwd_from}")
                        break

    # 2. Community Note citations -> seed tweet (web articles + direct Telegram posts)
    seed_id = f"x:{case['seed_tweet_id']}"
    note_urls = json.loads(case.get("note_urls_json") or "[]")
    for u in note_urls:
        cu = canonicalize(u, unwrap=False)
        if cu and not is_social_url(cu):
            art_id = web_post_id(cu)
            _add_edge(art_id, seed_id, "NOTE_CITES", case.get("note_text") or "Community Note citation")
    for ch, mid in extract_telegram_msg_refs(note_urls):
        _add_edge(f"tg:{ch}/{mid}", seed_id, "NOTE_CITES", case.get("note_text") or f"Community Note cites t.me/{ch}/{mid}")

    return {"edges_count": len(seen_edges), "anomalies": anomalies}
