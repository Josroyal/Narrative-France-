"""Step 8: Automatic QA checklist -> reports/<case_id>.qa.md."""

import json
from pathlib import Path
import sqlite3
import time
from typing import Any, Dict, List, Optional, Tuple

from collector import load_config, resolve_path
from collector.db import get_case, get_case_posts, get_post, update_case_status
from collector.s2_hydrate import EXPECTED_SYNDICATION_FIELDS
from collector.s9_export import ui_rendered_node_ids


def run_qa(
    conn: sqlite3.Connection,
    case_id: str,
    graph: Optional[Dict[str, Any]] = None,
    reports_dir: Optional[Path] = None,
    exports_dir: Optional[Path] = None,
    raw_dir: Optional[Path] = None,
) -> Tuple[bool, str]:
    """Run QA checks for a case and write reports/<case_id>.qa.md."""
    cfg = load_config()
    if reports_dir is None:
        reports_dir = resolve_path(cfg["paths"]["reports_dir"])
    if exports_dir is None:
        exports_dir = resolve_path(cfg["paths"]["exports_dir"])
    if raw_dir is None:
        raw_dir = resolve_path(cfg["paths"]["raw_dir"])

    reports_dir.mkdir(parents=True, exist_ok=True)
    case = get_case(conn, case_id)
    if not case:
        raise ValueError(f"Case {case_id!r} not found")

    posts = get_case_posts(conn, case_id)
    by_id = {p["post_id"]: p for p in posts}
    edges = [
        dict(r)
        for r in conn.execute("SELECT * FROM edges WHERE case_id = ?", (case_id,)).fetchall()
    ]

    if graph is None:
        gp = exports_dir / f"{case_id}.graph.json"
        if gp.exists():
            graph = json.loads(gp.read_text(encoding="utf-8"))

    # 1. Seed tweet hydrated
    seed_id = f"x:{case['seed_tweet_id']}"
    seed = get_post(conn, seed_id)
    c1_pass = bool(seed and (seed.get("text") or "").strip() and seed.get("created_ms") is not None)
    c1_detail = f"seed={seed_id}"

    # 2. Backward chain complete (check seed + backward-discovered posts)
    unresolved = []
    for p in posts:
        if p.get("discovered_by") not in ("seed", "backward"):
            continue
        for col in ("quoted_id", "reply_to_id"):
            ref = p.get(col)
            if ref and ref not in by_id and get_post(conn, ref) is None:
                unresolved.append(f"{p['post_id']}.{col}={ref}")
    c2_pass = len(unresolved) == 0
    c2_detail = f"unresolved={len(unresolved)}" + (f" ({', '.join(unresolved[:5])})" if unresolved else "")

    # 3. At least one source article with title and date
    dated_sources = [
        p for p in posts
        if p["platform"] == "web" and (p.get("text") or "").strip() and p.get("created_ms") is not None
    ]
    c3_pass = len(dated_sources) >= 1
    c3_detail = f"dated_sources={len(dated_sources)} / total_web={sum(1 for p in posts if p['platform'] == 'web')}"

    # 4. Every edge endpoint exists in posts
    dangling = [
        e["edge_id"] for e in edges
        if get_post(conn, e["source_id"]) is None or get_post(conn, e["target_id"]) is None
    ]
    c4_pass = len(dangling) == 0
    c4_detail = f"dangling_edges={len(dangling)}"

    # 5. No null timestamps (except flagged articles / missing) and no future timestamps
    now_ms = int(time.time() * 1000) + 60_000  # 1 min clock skew tolerance
    bad_ts = []
    flagged_articles = []
    for p in posts:
        metrics = json.loads(p.get("metrics_json") or "{}")
        if p["platform"] == "web" and p.get("created_ms") is None:
            flagged_articles.append(p["post_id"])
            continue
        if metrics.get("status") == "missing":
            continue
        if p.get("created_ms") is None or int(p["created_ms"]) > now_ms:
            bad_ts.append(p["post_id"])
    c5_pass = len(bad_ts) == 0
    c5_detail = f"bad_timestamps={len(bad_ts)}, undated_articles={len(flagged_articles)}"

    # 6. Causal order respected for every edge
    anomalies = [
        f"{e['edge_id']} (delta_t_ms={e['delta_t_ms']})"
        for e in edges
        if e.get("delta_t_ms") is not None and int(e["delta_t_ms"]) < 0
    ]
    c6_pass = len(anomalies) == 0
    c6_detail = f"anomalies={len(anomalies)}"

    # 7. >= 80% of exported nodes have local image or are intentionally imageless
    exported_nodes = (graph or {}).get("nodes") or []
    if exported_nodes:
        ui_ids = ui_rendered_node_ids(graph or {})
        ok_media = 0
        for n in exported_nodes:
            if n["kind"] in ("echo", "missing"):
                ok_media += 1
                continue
            if n["id"] not in ui_ids:
                if not n.get("image"):
                    ok_media += 1
                continue
            p = by_id.get(n["id"], {})
            remote = json.loads(p.get("media_remote_json") or "[]")
            if n.get("image") or not remote:
                ok_media += 1
        ratio = ok_media / len(exported_nodes)
        c7_pass = ratio >= 0.80
        c7_detail = f"{ok_media}/{len(exported_nodes)} ({ratio:.0%})"
    else:
        c7_pass = False
        c7_detail = "no exported graph"

    # 8. Visible node count between 15 and 80
    min_n = int(cfg["export"]["target_min_nodes"])
    max_n = int(cfg["export"]["target_max_nodes"])
    n_count = len(exported_nodes)
    c8_pass = min_n <= n_count <= max_n
    c8_detail = f"visible_nodes={n_count} (target {min_n}..{max_n})"

    # 9. X request budget used vs cap
    total_x = conn.execute(
        "SELECT COUNT(*) AS c FROM fetch_log WHERE kind IN ('twscrape_detail', 'twscrape_search')"
    ).fetchone()["c"]
    cap_total = int(cfg["budgets"]["max_x_requests_total"])
    c9_pass = total_x <= cap_total
    c9_detail = f"total_x_requests={total_x} / {cap_total}"

    # 10. Missing syndication fields across cached responses for this case
    missing_counts: Dict[str, int] = {}
    for p in posts:
        if p["platform"] == "x" and p.get("raw_ref") and "syndication" in str(p["raw_ref"]):
            rp = resolve_path(p["raw_ref"])
            if rp.exists():
                try:
                    raw = json.loads(rp.read_text(encoding="utf-8"))
                    for f in EXPECTED_SYNDICATION_FIELDS:
                        if f not in raw:
                            missing_counts[f] = missing_counts.get(f, 0) + 1
                    if "followers_count" not in (raw.get("user") or {}):
                        missing_counts["user.followers_count"] = missing_counts.get("user.followers_count", 0) + 1
                except Exception:
                    pass

    checks = [
        ("Seed tweet hydrated, text non-empty, timestamp parsed", c1_pass, c1_detail),
        ("Backward chain complete", c2_pass, c2_detail),
        ("At least one source article with title and date", c3_pass, c3_detail),
        ("Every edge endpoint exists in posts", c4_pass, c4_detail),
        ("No null/future timestamps (except flagged articles)", c5_pass, c5_detail),
        ("Causal order respected for every edge", c6_pass, c6_detail),
        (">= 80% exported nodes have local image or are intentionally imageless", c7_pass, c7_detail),
        ("Visible node count within target range", c8_pass, c8_detail),
        ("X request budget within cap", c9_pass, c9_detail),
    ]

    all_passed = all(ok for _, ok, _ in checks)
    lines = [
        f"# QA Report — `{case_id}`",
        "",
        f"**Title:** {case.get('title') or case_id}",
        f"**Overall:** {'PASS' if all_passed else 'FAIL / NEEDS REVIEW'}",
        "",
        "## Checklist",
        "",
    ]
    for label, ok, detail in checks:
        box = "x" if ok else " "
        status = "PASS" if ok else "FAIL"
        lines.append(f"- [{box}] **{status}** — {label} ({detail})")

    if anomalies:
        lines.extend(["", "## Causal Order Anomalies", ""])
        for a in anomalies:
            lines.append(f"- {a}")

    if flagged_articles:
        lines.extend(["", "## Undated Source Articles", ""])
        for fa in flagged_articles:
            lines.append(f"- `{fa}`")

    lines.extend(["", "## Missing Syndication Fields", ""])
    if missing_counts:
        for k, v in sorted(missing_counts.items()):
            lines.append(f"- `{k}`: missing in {v} syndication response(s)")
    else:
        lines.append("- None (or no syndication responses checked)")

    md = "\n".join(lines) + "\n"
    out_path = reports_dir / f"{case_id}.qa.md"
    out_path.write_text(md, encoding="utf-8")

    if all_passed:
        update_case_status(conn, case_id, "qa_ok")

    return all_passed, md
