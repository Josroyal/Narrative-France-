"""Resumable orchestrator: runs steps s2..s9 for one case_id."""

import argparse
from pathlib import Path
import shutil
import sqlite3
from typing import Any, Dict, Optional

from collector import load_cases, load_config, resolve_path
from collector.cache import StopCollection
from collector.db import get_case, init_db, update_case_status, upsert_case
from collector.s1_notes_seed import load_note_metadata
from collector.s2_hydrate import hydrate_tweet
from collector.s3_backward import run_backward
from collector.s4_sources import run_sources
from collector.s5_forward_x import run_forward
from collector.s6_telegram import fetch_cited_telegram_posts, run_telegram
from collector.s7_edges import build_edges
from collector.s8_qa import run_qa
from collector.s9_export import export_case

STAGES = ["hydrate", "backward", "sources", "forward", "telegram", "edges", "export", "qa"]


def _ensure_case_in_db(conn: sqlite3.Connection, case_cfg: Dict[str, Any]) -> Dict[str, Any]:
    case_id = case_cfg["case_id"]
    existing = get_case(conn, case_id)
    if existing:
        return existing

    note_id = str(case_cfg.get("note_id") or "")
    note_meta = load_note_metadata(note_id) if note_id else None

    upsert_case(
        conn,
        {
            "case_id": case_id,
            "title": case_cfg.get("title") or case_id,
            "seed_tweet_id": str(case_cfg["seed_tweet_id"]),
            "note_id": note_id or None,
            "note_text": (note_meta or {}).get("note_text") or case_cfg.get("note_text") or "",
            "note_urls_json": (note_meta or {}).get("note_urls") or case_cfg.get("note_urls") or [],
            "note_classification_json": (note_meta or {}).get("note_classification") or {},
            "note_created_ms": (note_meta or {}).get("note_created_ms"),
            "note_first_shown_ms": (note_meta or {}).get("note_first_shown_ms"),
            "language": (note_meta or {}).get("language") or case_cfg.get("language") or "fr",
            "status": "new",
        },
    )
    return get_case(conn, case_id)  # type: ignore


def _ui_used_media_names(graph: Dict[str, Any]) -> set:
    """Return image filenames actually rendered in Case View or Universe View."""
    nodes = graph.get("nodes") or []
    edges = graph.get("edges") or []
    by_id = {n["id"]: n for n in nodes}
    used = set()

    def _add(n: Optional[Dict[str, Any]]) -> None:
        if n and n.get("image"):
            used.add(Path(n["image"]).name)

    # 1. Top 4 valid Origin Sources cited by Note (or fallback valid sources)
    note_src_ids = {e["source"] for e in edges if e.get("type") == "NOTE_CITES"}
    valid_sources = [
        n for n in nodes
        if n.get("kind") == "source"
        and (n.get("text") or "").strip()
        and "deleted or unavailable" not in (n.get("title") or "").lower()
    ]
    note_sources = [n for n in valid_sources if not note_src_ids or n["id"] in note_src_ids]
    shown_sources = sorted(note_sources or valid_sources, key=lambda n: 0 if n.get("image") else 1)[:4]
    for s in shown_sources:
        _add(s)

    # 2. Seed + backward spine posts + verified Telegram posts
    seed = next((n for n in nodes if n.get("role") == "seed" or n.get("has_note")), None)
    _add(seed)
    spine_ids = {seed["id"]} if seed else set()
    if seed:
        curr = seed["id"]
        for _ in range(5):
            pe = next(
                (e for e in edges if e.get("target") == curr and e.get("type") in ("QUOTES", "REPLIES_TO") and e.get("source") in by_id),
                None,
            )
            if not pe or pe["source"] in spine_ids:
                break
            curr = pe["source"]
            spine_ids.add(curr)
            _add(by_id[curr])

    for n in nodes:
        if n.get("platform") == "telegram":
            _add(n)

    # 3. Single top-engagement amplifier per case (for Universe View Quick Peek)
    non_spine_posts = [
        n for n in nodes
        if n.get("kind") == "post" and n["id"] not in spine_ids and n.get("platform") == "x"
    ]
    if non_spine_posts:
        top_amp = max(non_spine_posts, key=lambda n: int((n.get("metrics") or {}).get("likes") or 0))
        _add(top_amp)

    return used


def sync_viewer_assets(exports_dir: Path, media_dir: Path, viewer_public_dir: Path) -> None:
    """Copy exports/*.graph.json and ONLY UI-rendered thumbnails into viewer/public/."""
    import json

    if not viewer_public_dir.parent.exists():
        return
    out_exports = viewer_public_dir / "exports"
    out_media = viewer_public_dir / "media"
    out_exports.mkdir(parents=True, exist_ok=True)
    out_media.mkdir(parents=True, exist_ok=True)

    index_entries = []
    needed_media = set()
    if exports_dir.exists():
        for f in sorted(exports_dir.glob("*.graph.json")):
            shutil.copy2(f, out_exports / f.name)
            index_entries.append(f.name)
            try:
                needed_media.update(_ui_used_media_names(json.loads(f.read_text(encoding="utf-8"))))
            except Exception:
                pass
    (out_exports / "index.json").write_text(
        json_dumps_pretty(index_entries), encoding="utf-8"
    )

    # Copy only needed UI images and prune stale/unused files from viewer/public/media/
    if media_dir.exists():
        for fname in sorted(needed_media):
            src = media_dir / fname
            if src.exists():
                shutil.copy2(src, out_media / fname)

    for existing in list(out_media.glob("*.jpg")):
        if existing.name not in needed_media:
            existing.unlink()


def json_dumps_pretty(obj: Any) -> str:
    import json
    return json.dumps(obj, ensure_ascii=False, indent=2)


def run_pipeline(
    case_cfg: Dict[str, Any],
    until: str = "qa",
    conn: Optional[sqlite3.Connection] = None,
) -> None:
    """Run steps s2..s9 up to `until` for a single case."""
    cfg = load_config()
    own_conn = conn is None
    if conn is None:
        conn = init_db()

    try:
        case = _ensure_case_in_db(conn, case_cfg)
        case_id = case["case_id"]
        stop_idx = STAGES.index(until) if until in STAGES else len(STAGES) - 1

        # Step 2: Hydrate seed
        if stop_idx >= STAGES.index("hydrate"):
            if case["status"] == "new":
                print(f"[{case_id}] Step 2: hydrating seed x:{case['seed_tweet_id']}")
                hydrate_tweet(
                    conn,
                    case["seed_tweet_id"],
                    case_id=case_id,
                    discovered_by="seed",
                    has_community_note=1,
                    discovery_order=0,
                )
                update_case_status(conn, case_id, "hydrated")
            else:
                print(f"[{case_id}] Step 2: already hydrated (status={case['status']})")

        # Step 3: Backward walk
        if stop_idx >= STAGES.index("backward"):
            case = get_case(conn, case_id)  # type: ignore
            if case["status"] in ("new", "hydrated"):
                print(f"[{case_id}] Step 3: backward walk")
                n_vis, missing = run_backward(conn, case_id)
                print(f"[{case_id}]   visited={n_vis}, missing_syndication_fields={missing}")
            else:
                print(f"[{case_id}] Step 3: already done (status={case['status']})")

        # Step 4: Source articles
        if stop_idx >= STAGES.index("sources"):
            print(f"[{case_id}] Step 4: collecting source articles")
            n_src = run_sources(conn, case_id)
            print(f"[{case_id}]   sources={n_src}")

        # Step 5: Forward expansion on X (laptop only, logged in)
        if stop_idx >= STAGES.index("forward"):
            case = get_case(conn, case_id)  # type: ignore
            if case["status"] not in ("forward_done", "qa_ok"):
                print(f"[{case_id}] Step 5: forward expansion on X")
                w_before = int(case_cfg.get("window_days_before", cfg["date_windows"]["default_window_days_before"]))
                w_after = int(case_cfg.get("window_days_after", cfg["date_windows"]["default_window_days_after"]))
                reqs = run_forward(conn, case_id, window_days_before=w_before, window_days_after=w_after)
                print(f"[{case_id}]   twscrape requests={reqs}")
            else:
                print(f"[{case_id}] Step 5: already done (status={case['status']})")

        # Step 6: Telegram (direct t.me/<ch>/<id> citations + optional configured channels)
        if stop_idx >= STAGES.index("telegram"):
            n_cited_tg = fetch_cited_telegram_posts(conn, case_id)
            if n_cited_tg:
                print(f"[{case_id}] Step 6: fetched {n_cited_tg} directly cited Telegram post(s)")
            channels = case_cfg.get("telegram_channels") or []
            if channels:
                print(f"[{case_id}] Step 6: Telegram channels {channels}")
                w_before = int(case_cfg.get("window_days_before", cfg["date_windows"]["default_window_days_before"]))
                w_after = int(case_cfg.get("window_days_after", cfg["date_windows"]["default_window_days_after"]))
                n_tg = run_telegram(
                    conn,
                    case_id,
                    channels,
                    window_days_before=w_before,
                    window_days_after=w_after,
                    queries=case_cfg.get("telegram_queries"),
                )
                print(f"[{case_id}]   telegram matches={n_tg}")

        # Step 7: Edges
        if stop_idx >= STAGES.index("edges"):
            print(f"[{case_id}] Step 7: building edges")
            res = build_edges(conn, case_id)
            print(f"[{case_id}]   edges={res['edges_count']}, anomalies={len(res['anomalies'])}")

        # Step 9: Export (before QA so QA can inspect exported graph)
        graph = None
        if stop_idx >= STAGES.index("export"):
            print(f"[{case_id}] Step 9: exporting graph JSON")
            graph = export_case(conn, case_id)
            print(f"[{case_id}]   nodes={len(graph['nodes'])}, edges={len(graph['edges'])}, events={len(graph['events'])}")
            sync_viewer_assets(
                resolve_path(cfg["paths"]["exports_dir"]),
                resolve_path(cfg["paths"]["media_dir"]),
                resolve_path("viewer/public"),
            )

        # Step 8: QA report
        if stop_idx >= STAGES.index("qa"):
            print(f"[{case_id}] Step 8: running QA checklist")
            passed, _ = run_qa(conn, case_id, graph=graph)
            print(f"[{case_id}]   QA {'PASS' if passed else 'NEEDS REVIEW'} -> reports/{case_id}.qa.md")

    except StopCollection as e:
        print(f"[STOPPED] {e}. Progress is saved; resume later.")
    finally:
        if own_conn:
            conn.close()


def main() -> None:
    parser = argparse.ArgumentParser(description="Run Narrative Observatory Phase 1 pipeline for one case")
    parser.add_argument("--case", required=True, help="Case ID from cases.yaml (e.g. fr-001)")
    parser.add_argument(
        "--until",
        choices=STAGES,
        default="qa",
        help="Stop after this stage (default: qa = full pipeline)",
    )
    args = parser.parse_args()

    cases = load_cases()
    case_cfg = next((c for c in cases if c.get("case_id") == args.case), None)
    if not case_cfg:
        raise SystemExit(f"Case {args.case!r} not found in cases.yaml")

    run_pipeline(case_cfg, until=args.until)


if __name__ == "__main__":
    main()
