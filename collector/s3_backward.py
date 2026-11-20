"""Step 3: Backward walk along quoted_id and reply_to_id chains."""

from collections import deque
from pathlib import Path
import sqlite3
from typing import Dict, List, Optional, Set, Tuple

from collector import load_config
from collector.db import get_case, get_post, update_case_status, upsert_edge
from collector.s2_hydrate import hydrate_tweet


def run_backward(
    conn: sqlite3.Connection,
    case_id: str,
    max_depth: Optional[int] = None,
    raw_dir: Optional[Path] = None,
    media_dir: Optional[Path] = None,
    download_media: bool = True,
) -> Tuple[int, List[str]]:
    """Walk quoted_id and reply_to_id from the seed tweet up to max_depth.

    Returns (nodes_visited, missing_fields_accumulated).
    """
    case = get_case(conn, case_id)
    if not case:
        raise ValueError(f"Case {case_id!r} not found in database")

    if max_depth is None:
        cfg = load_config()
        max_depth = int(cfg["budgets"]["max_backward_depth"])

    seed_post_id = f"x:{case['seed_tweet_id']}"
    seed = get_post(conn, seed_post_id)
    if not seed:
        seed, _ = hydrate_tweet(
            conn,
            case["seed_tweet_id"],
            case_id=case_id,
            discovered_by="seed",
            has_community_note=1,
            discovery_order=0,
            raw_dir=raw_dir,
            media_dir=media_dir,
            download_media=download_media,
        )

    visited: Set[str] = set()
    missing_fields: List[str] = []
    queue: deque = deque([(seed_post_id, 0)])

    while queue:
        current_id, depth = queue.popleft()
        if current_id in visited:
            continue
        visited.add(current_id)

        current = get_post(conn, current_id)
        if not current or depth >= max_depth:
            continue

        for rel_col, edge_type, evidence in (
            ("quoted_id", "QUOTES", "quoted_id field"),
            ("reply_to_id", "REPLIES_TO", "reply_to_id field"),
        ):
            parent_id = current.get(rel_col)
            if not parent_id:
                continue

            parent = get_post(conn, parent_id)
            if not parent:
                parent, mf = hydrate_tweet(
                    conn,
                    parent_id,
                    case_id=case_id,
                    discovered_by="backward",
                    has_community_note=0,
                    raw_dir=raw_dir,
                    media_dir=media_dir,
                    download_media=download_media,
                )
                missing_fields.extend(mf)

            if parent:
                delta_t = None
                if current.get("created_ms") is not None and parent.get("created_ms") is not None:
                    delta_t = int(current["created_ms"]) - int(parent["created_ms"])
                upsert_edge(
                    conn,
                    {
                        "edge_id": f"{edge_type}:{parent_id}->{current_id}",
                        "case_id": case_id,
                        "source_id": parent_id,
                        "target_id": current_id,
                        "edge_type": edge_type,
                        "delta_t_ms": delta_t,
                        "confidence": 1.0,
                        "evidence": evidence,
                    },
                )
                # Only continue walking if parent actually has content (not missing placeholder)
                if parent.get("created_ms") is not None and parent_id not in visited:
                    queue.append((parent_id, depth + 1))

    update_case_status(conn, case_id, "backward_done")
    return len(visited), sorted(set(missing_fields))
