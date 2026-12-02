"""Step 10: Export the whole ecosystem (every account and source across all cases) for Universe.

Writes exports/ecosystem.json and viewer/public/exports/ecosystem.json.

Nodes are accounts and sources, links are who quoted, replied to or cited whom.
Accounts that are not public (under the follower threshold and not verified) are
pseudonymised: they get a stable alias and no handle, name or follower count.
"""

import argparse
import json
import random
import sqlite3
import time
from collections import defaultdict
from pathlib import Path
from typing import Any, Dict, List, Optional

from collector import ROOT_DIR, load_config, resolve_path


def _chain_to_seed(seed_post: str, edges: List[sqlite3.Row], case_id: str) -> List[str]:
    """Posts quoted or replied to on the way to the noted post, oldest first."""
    chain = [seed_post]
    cur = seed_post
    for _ in range(4):
        parent = next(
            (
                e["source_id"]
                for e in edges
                if e["case_id"] == case_id
                and e["target_id"] == cur
                and e["edge_type"] in ("QUOTES", "REPLIES_TO")
                and e["source_id"] not in chain
            ),
            None,
        )
        if not parent:
            break
        chain.insert(0, parent)
        cur = parent
    return chain


def export_ecosystem(db_path: Optional[Path] = None, synthetic: int = 0, seed: int = 7) -> Dict[str, Any]:
    cfg = load_config()
    db_path = db_path or resolve_path(cfg["paths"]["db_path"])
    con = sqlite3.connect(db_path)
    con.row_factory = sqlite3.Row

    actors = {r["actor_id"]: r for r in con.execute("SELECT * FROM actors")}
    posts = {r["post_id"]: r for r in con.execute("SELECT post_id, actor_id, case_id, platform, created_ms FROM posts")}
    edges = list(con.execute("SELECT case_id, source_id, target_id, edge_type FROM edges"))
    cases = list(con.execute("SELECT case_id, seed_tweet_id, note_created_ms, note_first_shown_ms FROM cases ORDER BY case_id"))

    # Activity per actor: posts, cases, first seen.
    posts_by_actor: Dict[str, int] = defaultdict(int)
    cases_by_actor: Dict[str, set] = defaultdict(set)
    first_ms: Dict[str, int] = {}
    for p in posts.values():
        a = p["actor_id"]
        if not a or a not in actors:
            continue
        posts_by_actor[a] += 1
        cases_by_actor[a].add(p["case_id"])
        if p["created_ms"]:
            first_ms[a] = min(first_ms.get(a, p["created_ms"]), p["created_ms"])

    # Stable aliases for private accounts, numbered by first appearance.
    alias: Dict[str, str] = {}
    private_ids = sorted(
        (a for a, r in actors.items() if not r["is_media_or_public"] and a in posts_by_actor),
        key=lambda a: (first_ms.get(a, 0), a),
    )
    for i, a in enumerate(private_ids, 1):
        alias[a] = f"p{i:04d}"

    def node_id(a: str) -> str:
        return alias.get(a, a)

    # Roles per case: the noted post's account, the chain behind it, and the sources the Note cites.
    case_out = []
    roles: Dict[str, set] = defaultdict(set)
    for c in cases:
        cid = c["case_id"]
        seed_post = f"x:{c['seed_tweet_id']}"
        chain = [pid for pid in _chain_to_seed(seed_post, edges, cid) if pid in posts]
        path = []
        for pid in chain:
            a = posts[pid]["actor_id"]
            if a in actors and node_id(a) not in path:
                path.append(node_id(a))
        note_sources = []
        for e in edges:
            if e["case_id"] == cid and e["edge_type"] == "NOTE_CITES" and e["source_id"] in posts:
                a = posts[e["source_id"]]["actor_id"]
                if a in actors and node_id(a) not in note_sources:
                    note_sources.append(node_id(a))
                    roles[a].add("note_source")
        if seed_post in posts:
            roles[posts[seed_post]["actor_id"]].add("noted")
        if len(chain) > 1:
            roles[posts[chain[0]]["actor_id"]].add("origin")
        case_out.append(
            {
                "id": cid,
                "path": path,
                "noteSources": note_sources,
                "seedMs": posts[seed_post]["created_ms"] if seed_post in posts else None,
                "noteCreatedMs": c["note_created_ms"],
                "noteShownMs": c["note_first_shown_ms"],
            }
        )

    # Account-to-account links, aggregated over posts: who quoted, replied to or cited whom.
    agg: Dict[tuple, Dict[str, Any]] = {}
    for e in edges:
        s = posts.get(e["source_id"])
        t = posts.get(e["target_id"])
        if not s or not t or s["actor_id"] not in actors or t["actor_id"] not in actors or s["actor_id"] == t["actor_id"]:
            continue
        key = (node_id(s["actor_id"]), node_id(t["actor_id"]), e["edge_type"])
        link = agg.setdefault(key, {"s": key[0], "t": key[1], "type": key[2], "w": 0, "cases": set()})
        link["w"] += 1
        link["cases"].add(e["case_id"])

    nodes = []
    for a, r in actors.items():
        if a not in posts_by_actor:
            continue
        public = bool(r["is_media_or_public"])
        node: Dict[str, Any] = {
            "id": node_id(a),
            "kind": r["platform"],
            "public": public,
            "label": (r["handle"] if r["platform"] != "x" else f"@{r['handle']}") if public else None,
            "posts": posts_by_actor[a],
            "cases": sorted(cases_by_actor[a]),
            "roles": sorted(roles.get(a, set())),
            "firstMs": first_ms.get(a),
            "synthetic": False,
        }
        if public and r["followers"]:
            node["followers"] = r["followers"]
        nodes.append(node)

    links = [{**l, "cases": sorted(l["cases"])} for l in agg.values()]
    if synthetic:
        add_synthetic(nodes, links, synthetic, seed)

    out = {
        "generatedMs": int(time.time() * 1000),
        "nodes": nodes,
        "links": links,
        "cases": case_out,
        "meta": {
            "accounts": sum(1 for n in nodes if n["kind"] != "web"),
            "sources": sum(1 for n in nodes if n["kind"] == "web"),
            "private": len(alias),
            "synthetic": sum(1 for n in nodes if n["synthetic"]),
        },
    }

    payload = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
    targets = [resolve_path(cfg["paths"]["exports_dir"]) / "ecosystem.json", ROOT_DIR / "viewer" / "public" / "exports" / "ecosystem.json"]
    for path in targets:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(payload, encoding="utf-8")
    return out


def add_synthetic(nodes: List[Dict[str, Any]], links: List[Dict[str, Any]], count: int, seed: int) -> None:
    """Fill the map with SYNTHETIC accounts for demos at scale. Every one is flagged synthetic.

    Synthetic accounts reply to or quote real accounts in a story, with a preference for
    accounts that already draw attention, and a few (about 4%) appear in two stories.
    They never carry a handle, roles or followers, so they cannot be mistaken for findings.
    """
    rng = random.Random(seed)
    by_case: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
    for n in nodes:
        if n["kind"] != "web":
            for c in n["cases"]:
                by_case[c].append(n)
    cases = sorted(by_case)
    if not cases:
        return
    weight = defaultdict(int)
    for l in links:
        weight[l["s"]] += l["w"]
        weight[l["t"]] += l["w"]
    first_by_case = {c: min((n["firstMs"] or 0) for n in by_case[c]) for c in cases}
    for i in range(count):
        home = rng.choice(cases)
        story = [home]
        if rng.random() < 0.04:
            story.append(rng.choice([c for c in cases if c != home] or [home]))
        sid = f"s{i + 1:05d}"
        nodes.append(
            {
                "id": sid,
                "kind": "x",
                "public": False,
                "label": None,
                "posts": 1 + int(rng.random() < 0.3),
                "cases": sorted(set(story)),
                "roles": [],
                "firstMs": first_by_case[home] + int(rng.random() * 48 * 3_600_000),
                "synthetic": True,
            }
        )
        for c in set(story):
            pool = by_case[c]
            target = rng.choices(pool, weights=[1 + weight[n["id"]] for n in pool])[0]
            links.append({"s": target["id"], "t": sid, "type": "REPLIES_TO" if rng.random() < 0.6 else "QUOTES", "w": 1, "cases": [c], "synthetic": True})


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Export the ecosystem map for Universe.")
    parser.add_argument("--synthetic", type=int, default=0, help="add N SYNTHETIC accounts (flagged as synthetic) for demos at scale")
    parser.add_argument("--seed", type=int, default=7, help="random seed for synthetic accounts")
    args = parser.parse_args()
    result = export_ecosystem(synthetic=args.synthetic, seed=args.seed)
    print(
        f"ecosystem: {len(result['nodes'])} nodes, {len(result['links'])} links, "
        f"{len(result['cases'])} cases, {result['meta']['private']} pseudonymised, {result['meta']['synthetic']} synthetic"
    )
