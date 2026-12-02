"""Unit tests for Narrative Observatory Phase 1 collector utilities and pipeline."""

import json
from pathlib import Path

import pandas as pd
import pytest

from collector.cache import StopCollection, cached_fetch
from collector.db import get_case, get_post, init_db, upsert_actor, upsert_case, upsert_post
from collector.run_case import sync_viewer_assets
from collector.s1_notes_seed import process_notes
from collector.s2_hydrate import compute_syndication_token, parse_syndication_payload
from collector.s4_sources import run_sources
from collector.s5_forward_x import _download_top_amplifier_media
from collector.s7_edges import build_edges
from collector.s8_qa import run_qa
from collector.s9_export import export_case
from collector.timeutil import normalize
from collector.urls import canonicalize, is_social_url, web_post_id


def test_timeutil_all_formats():
    # X legacy
    ms, iso = normalize("Wed Nov 18 10:05:00 +0000 2026")
    assert iso == "2026-11-18T10:05:00Z"
    assert ms == 1794996300000

    # ISO-8601 with Z
    ms2, iso2 = normalize("2026-11-18T10:05:00Z")
    assert (ms2, iso2) == (ms, iso)

    # ISO-8601 with offset (+01:00 -> 09:05Z)
    ms3, iso3 = normalize("2026-11-18T10:05:00+01:00")
    assert iso3 == "2026-11-18T09:05:00Z"

    # GDELT YYYYMMDDHHMMSS
    ms4, iso4 = normalize("20261118100500")
    assert iso4 == "2026-11-18T10:05:00Z"

    # Epoch seconds & milliseconds
    assert normalize(1794996300)[1] == "2026-11-18T10:05:00Z"
    assert normalize(1794996300000)[1] == "2026-11-18T10:05:00Z"
    assert normalize("1794996300")[1] == "2026-11-18T10:05:00Z"


def test_urls_canonicalize():
    u1 = "https://www.LeMonde.fr/politique/article/2026/03/02/test/amp/?utm_source=x&fbclid=123#frag"
    assert canonicalize(u1, unwrap=False) == "https://lemonde.fr/politique/article/2026/03/02/test"

    u2 = "https://m.francetvinfo.fr/faits-divers/story/?xtor=RSS-3&s=09"
    assert canonicalize(u2, unwrap=False) == "https://francetvinfo.fr/faits-divers/story"

    u3 = "https://twitter.com/someuser/status/1890000000000000000?s=20&t=abc"
    assert canonicalize(u3, unwrap=False) == "x:1890000000000000000"
    assert is_social_url("x:1890000000000000000")
    assert not is_social_url("https://lemonde.fr/article")


def test_cache_collect_once_and_rate_limit(tmp_path: Path):
    conn = init_db(tmp_path / "test.sqlite")
    raw_dir = tmp_path / "raw"
    calls = {"n": 0}

    def fetch_ok():
        calls["n"] += 1
        return "ok", 200, {"hello": "world"}

    s1, c1, p1 = cached_fetch(conn, "syndication", "123", fetch_ok, raw_dir=raw_dir)
    s2, c2, p2 = cached_fetch(conn, "syndication", "123", fetch_ok, raw_dir=raw_dir)
    assert calls["n"] == 1
    assert s1 == s2 == "ok"
    assert json.loads(c1) == json.loads(c2) == {"hello": "world"}
    assert p1 == p2

    def fetch_429():
        return "rate_limited", 429, None

    with pytest.raises(StopCollection):
        cached_fetch(conn, "syndication", "456", fetch_429, raw_dir=raw_dir)
    row = conn.execute("SELECT status FROM fetch_log WHERE kind='syndication' AND key='456'").fetchone()
    assert row["status"] == "rate_limited"


def test_s1_notes_seed_filtering_and_scoring(tmp_path: Path):
    notes_tsv = tmp_path / "notes-00000.tsv"
    status_tsv = tmp_path / "noteStatusHistory-00000.tsv"
    out_csv = tmp_path / "candidates.csv"

    notes_df = pd.DataFrame([
        {
            "noteId": "n1",
            "tweetId": "t1",
            "createdAtMillis": 1767225600000,  # 2026-01-01
            "classification": "MISINFORMED_OR_POTENTIALLY_MISLEADING",
            "misleadingMissingImportantContext": 1,
            "misleadingOutdatedInformation": 0,
            "summary": "Cet article du Monde dit exactement le contraire de ce qui est affirmé ici : https://www.lemonde.fr/politique/article/test.html",
        },
        {
            "noteId": "n2",
            "tweetId": "t2",
            "createdAtMillis": 1704067200000,  # 2024-01-01 (too old)
            "classification": "MISINFORMED_OR_POTENTIALLY_MISLEADING",
            "misleadingMissingImportantContext": 1,
            "misleadingOutdatedInformation": 0,
            "summary": "Old note https://lemonde.fr/old",
        },
        {
            "noteId": "n3",
            "tweetId": "t3",
            "createdAtMillis": 1767225600000,
            "classification": "NOT_MISLEADING",
            "misleadingMissingImportantContext": 0,
            "misleadingOutdatedInformation": 0,
            "summary": "Not misleading https://lemonde.fr/ok",
        },
    ])
    status_df = pd.DataFrame([
        {"noteId": "n1", "currentStatus": "CURRENTLY_RATED_HELPFUL", "timestampMillisOfFirstNonNMRStatus": 1767229200000},
        {"noteId": "n2", "currentStatus": "CURRENTLY_RATED_HELPFUL", "timestampMillisOfFirstNonNMRStatus": 1704070800000},
        {"noteId": "n3", "currentStatus": "CURRENTLY_RATED_HELPFUL", "timestampMillisOfFirstNonNMRStatus": 1767229200000},
    ])
    notes_df.to_csv(notes_tsv, sep="\t", index=False)
    status_df.to_csv(status_tsv, sep="\t", index=False)

    res = process_notes([notes_tsv], [status_tsv], out_csv, notes_since="2025-01-01")
    assert len(res) == 1
    assert res.iloc[0]["note_id"] == "n1"
    assert res.iloc[0]["lang"] == "fr"
    assert res.iloc[0]["score"] == 7  # +3 fr +2 .fr +2 missingContext


def test_end_to_end_edges_export_qa(tmp_path: Path):
    conn = init_db(tmp_path / "obs.sqlite")
    raw_dir = tmp_path / "raw"
    exports_dir = tmp_path / "exports"
    reports_dir = tmp_path / "reports"

    assert compute_syndication_token("20") != ""

    upsert_case(
        conn,
        {
            "case_id": "fr-test",
            "title": "Test Cascade FR",
            "seed_tweet_id": "1002",
            "note_id": "n1002",
            "note_text": "Note cites original article https://lemonde.fr/source",
            "note_urls_json": ["https://lemonde.fr/source"],
            "note_created_ms": normalize("2026-03-02T14:00:00Z")[0],
            "note_first_shown_ms": normalize("2026-03-02T15:00:00Z")[0],
            "language": "fr",
            "status": "forward_done",
        },
    )

    # Source article
    art_url = "https://lemonde.fr/source"
    art_id = web_post_id(art_url)
    upsert_actor(conn, {"actor_id": "web:lemonde.fr", "platform": "web", "handle": "lemonde.fr", "display_name": "Le Monde", "is_media_or_public": 1})
    upsert_post(conn, {
        "post_id": art_id, "platform": "web", "case_id": "fr-test", "actor_id": "web:lemonde.fr",
        "url": art_url, "created_ms": normalize("2026-03-02T08:00:00Z")[0], "created_iso": "2026-03-02T08:00:00Z",
        "text": "Article Headline\n\nLead paragraph.", "discovered_by": "source",
    })

    # Patient zero X (syndication payload)
    parse_syndication_payload(
        conn,
        "1001",
        {
            "id_str": "1001",
            "created_at": "Mon Mar 02 09:00:00 +0000 2026",
            "text": "Look at https://lemonde.fr/source",
            "lang": "fr",
            "favorite_count": 120,
            "conversation_count": 5,
            "entities": {"urls": [{"url": "https://lemonde.fr/source", "expanded_url": "https://lemonde.fr/source"}]},
            "user": {"id_str": "u1", "screen_name": "small_acct", "name": "Small", "followers_count": 300},
        },
        case_id="fr-test",
        discovered_by="backward",
        raw_dir=raw_dir,
        download_media=False,
    )

    # Seed tweet quoting 1001
    parse_syndication_payload(
        conn,
        "1002",
        {
            "id_str": "1002",
            "created_at": "Mon Mar 02 10:30:00 +0000 2026",
            "text": "Distorted claim!",
            "lang": "fr",
            "favorite_count": 500,
            "conversation_count": 20,
            "quoted_tweet": {"id_str": "1001"},
            "entities": {"urls": []},
            "user": {"id_str": "u2", "screen_name": "big_acct", "name": "Big", "followers_count": 50000},
        },
        case_id="fr-test",
        discovered_by="seed",
        has_community_note=1,
        discovery_order=0,
        raw_dir=raw_dir,
        download_media=False,
    )

    edge_res = build_edges(conn, "fr-test")
    assert edge_res["edges_count"] == 3  # CITES_SOURCE, QUOTES, NOTE_CITES
    assert edge_res["anomalies"] == []

    graph = export_case(conn, "fr-test", exports_dir=exports_dir)
    assert len(graph["nodes"]) == 3
    assert len(graph["edges"]) == 3
    assert graph["events"][0] == {"t": 0, "op": "add_node", "id": "x:1002"}

    # Check pseudonymisation of small_acct (<10k followers), including URL & JSON leak check
    authors = {n["id"]: n["author"] for n in graph["nodes"]}
    urls = {n["id"]: n["url"] for n in graph["nodes"]}
    assert authors["x:1001"] == "Compte X #1"
    assert urls["x:1001"] == "https://x.com/i/web/status/1001"
    assert authors["x:1002"] == "big_acct"
    assert urls["x:1002"] == "https://x.com/big_acct/status/1002"
    assert "small_acct" not in json.dumps(graph).lower()

    passed, md = run_qa(conn, "fr-test", graph=graph, reports_dir=reports_dir, exports_dir=exports_dir, raw_dir=raw_dir)
    assert not passed  # only 3 nodes (< 15 min target)
    assert "Visible node count within target range" in md
    assert (reports_dir / "fr-test.qa.md").exists()


def test_pseudonymisation_scrubs_mentions_and_sync_keeps_only_ui_media(tmp_path: Path):
    conn = init_db(tmp_path / "obs.sqlite")
    exports_dir = tmp_path / "exports"
    media_dir = tmp_path / "media"
    viewer_public_dir = tmp_path / "viewer" / "public"
    media_dir.mkdir(parents=True)
    viewer_public_dir.mkdir(parents=True)

    note_urls = [f"https://example.org/note-{i}" for i in range(1, 6)]
    upsert_case(
        conn,
        {
            "case_id": "fr-scrub",
            "title": "Scrub & Media Sync",
            "seed_tweet_id": "2001",
            "note_id": "n2001",
            "note_text": "Note cites " + " ".join(note_urls),
            "note_urls_json": note_urls,
            "note_created_ms": normalize("2026-03-02T14:00:00Z")[0],
            "note_first_shown_ms": normalize("2026-03-02T15:00:00Z")[0],
            "language": "fr",
            "status": "forward_done",
        },
    )

    cites_only_url = "https://example.org/cites-only"
    cites_only_id = web_post_id(cites_only_url)
    upsert_actor(conn, {"actor_id": "web:example.org", "platform": "web", "handle": "example.org", "display_name": "Example", "is_media_or_public": 1})
    upsert_post(conn, {
        "post_id": cites_only_id, "platform": "web", "case_id": "fr-scrub", "actor_id": "web:example.org",
        "url": cites_only_url, "created_ms": normalize("2026-03-02T08:00:00Z")[0], "created_iso": "2026-03-02T08:00:00Z",
        "text": "Cites-only source article", "media_local_path": "data/media/cites_only.jpg", "discovered_by": "source",
    })
    for i, nu in enumerate(note_urls, start=1):
        upsert_post(conn, {
            "post_id": web_post_id(nu), "platform": "web", "case_id": "fr-scrub", "actor_id": "web:example.org",
            "url": nu, "created_ms": normalize("2026-03-02T08:00:00Z")[0], "created_iso": "2026-03-02T08:00:00Z",
            "text": f"Note source {i}", "media_local_path": f"data/media/note_src_{i}.jpg", "discovered_by": "source",
        })

    # Private seed account (<10k followers)
    upsert_actor(conn, {"actor_id": "x:u_priv", "platform": "x", "handle": "priv_seed", "display_name": "Private", "followers": 100, "is_media_or_public": 0})
    upsert_post(conn, {
        "post_id": "x:2001", "platform": "x", "case_id": "fr-scrub", "actor_id": "x:u_priv",
        "url": "https://x.com/priv_seed/status/2001",
        "created_ms": normalize("2026-03-02T09:00:00Z")[0], "created_iso": "2026-03-02T09:00:00Z",
        "text": f"Claim citing {cites_only_url}", "outbound_urls_json": [cites_only_url],
        "has_community_note": 1, "discovered_by": "seed", "discovery_order": 0,
    })

    # Public reply mentioning @priv_seed (highest likes -> rendered as top amplifier in UniverseView)
    upsert_actor(conn, {"actor_id": "x:u_pub", "platform": "x", "handle": "pub_replier", "display_name": "Public", "followers": 50000, "is_media_or_public": 1})
    upsert_post(conn, {
        "post_id": "x:2002", "platform": "x", "case_id": "fr-scrub", "actor_id": "x:u_pub",
        "url": "https://x.com/pub_replier/status/2002",
        "created_ms": normalize("2026-03-02T10:00:00Z")[0], "created_iso": "2026-03-02T10:00:00Z",
        "text": "@priv_seed this is wrong", "reply_to_id": "x:2001",
        "metrics_json": {"likes": 120, "retweets": 10, "quotes": 1, "replies": 2, "views": 500},
        "media_local_path": "data/media/reply_img.jpg", "discovered_by": "forward_reply", "discovery_order": 1,
    })
    # Lower-likes reply with image -> NOT rendered in UI -> image must be nulled on export and excluded from sync
    upsert_post(conn, {
        "post_id": "x:2003", "platform": "x", "case_id": "fr-scrub", "actor_id": "x:u_pub",
        "url": "https://x.com/pub_replier/status/2003",
        "created_ms": normalize("2026-03-02T10:05:00Z")[0], "created_iso": "2026-03-02T10:05:00Z",
        "text": "@priv_seed minor reply", "reply_to_id": "x:2001",
        "metrics_json": {"likes": 3, "retweets": 0, "quotes": 0, "replies": 0, "views": 40},
        "media_local_path": "data/media/non_ui_reply.jpg", "discovered_by": "forward_reply", "discovery_order": 2,
    })

    build_edges(conn, "fr-scrub")
    graph = export_case(conn, "fr-scrub", exports_dir=exports_dir)
    raw_json = (exports_dir / "fr-scrub.graph.json").read_text(encoding="utf-8")
    assert "priv_seed" not in raw_json.lower()

    by_id = {n["id"]: n for n in graph["nodes"]}
    assert by_id["x:2001"]["author"] == "Compte X #1"
    assert by_id["x:2001"]["url"] == "https://x.com/i/web/status/2001"
    assert by_id["x:2002"]["text"] == "@Compte X #1 this is wrong"
    assert by_id["x:2002"]["title"] == "@Compte X #1 this is wrong"
    assert by_id[cites_only_id]["image"] == "media/cites_only.jpg"
    assert by_id["x:2002"]["image"] == "media/reply_img.jpg"
    assert by_id["x:2003"]["image"] is None

    # Populate media_dir with all images + unused + stale
    for fname in ["cites_only.jpg", "reply_img.jpg", "non_ui_reply.jpg", "unused.jpg"] + [f"note_src_{i}.jpg" for i in range(1, 6)]:
        (media_dir / fname).write_bytes(b"img")
    (viewer_public_dir / "media").mkdir(parents=True, exist_ok=True)
    (viewer_public_dir / "media" / "stale.jpg").write_bytes(b"stale")

    sync_viewer_assets(exports_dir, media_dir, viewer_public_dir)

    kept_media = {p.name for p in (viewer_public_dir / "media").glob("*.jpg")}
    assert kept_media == {"cites_only.jpg", "note_src_1.jpg", "note_src_2.jpg", "note_src_3.jpg", "reply_img.jpg"}
    # Every non-null image reference in exported JSON exists in viewer/public/media
    for n in graph["nodes"]:
        if n["image"]:
            assert (viewer_public_dir / n["image"]).exists()


def test_future_extraction_caps_unused_images(tmp_path: Path, monkeypatch):
    conn = init_db(tmp_path / "obs.sqlite")
    raw_dir = tmp_path / "raw"
    media_dir = tmp_path / "media"
    media_dir.mkdir(parents=True)

    urls = [
        "https://example.org/spine",
        "https://example.org/note-a",
        "https://example.org/note-b",
        "https://example.org/note-c",
    ]
    upsert_case(
        conn,
        {
            "case_id": "fr-cap",
            "title": "Image Cap Test",
            "seed_tweet_id": "3001",
            "note_id": "n3001",
            "note_text": "Note",
            "note_urls_json": urls[1:],
            "note_created_ms": normalize("2026-03-02T14:00:00Z")[0],
            "note_first_shown_ms": normalize("2026-03-02T15:00:00Z")[0],
            "language": "fr",
            "status": "backward_done",
        },
    )
    upsert_actor(conn, {"actor_id": "x:u1", "platform": "x", "handle": "pub1", "display_name": "Pub", "followers": 20000, "is_media_or_public": 1})
    upsert_post(conn, {
        "post_id": "x:3001", "platform": "x", "case_id": "fr-cap", "actor_id": "x:u1",
        "url": "https://x.com/pub1/status/3001",
        "created_ms": normalize("2026-03-02T09:00:00Z")[0], "created_iso": "2026-03-02T09:00:00Z",
        "text": "Seed", "outbound_urls_json": [urls[0]], "has_community_note": 1, "discovered_by": "seed",
    })

    def fake_cached_fetch(c, kind, key, fetch_fn, ext="json", raw_dir=None):
        html = f"""<html><head>
            <title>Title {key}</title>
            <meta property="og:image" content="https://cdn.example.org/{key.rsplit('/', 1)[-1]}.jpg" />
        </head><body><article><p>Body text for {key}.</p></article></body></html>"""
        return "ok", html, f"raw/{key.rsplit('/', 1)[-1]}.html"

    saved_calls = []

    def fake_save_image(c, post_id, img_urls, media_dir=None, raw_dir=None):
        saved_calls.append(post_id)
        return f"data/media/{post_id.replace(':', '_')}.jpg"

    monkeypatch.setattr("collector.s4_sources.cached_fetch", fake_cached_fetch)
    monkeypatch.setattr("collector.s4_sources.save_first_image", fake_save_image)

    run_sources(conn, "fr-cap", raw_dir=raw_dir, media_dir=media_dir, max_source_images=2)
    assert saved_calls == [web_post_id(urls[0]), web_post_id(urls[1])]

    # Step 5 helper: only downloads image for the single highest-likes amplifier
    upsert_post(conn, {
        "post_id": "x:3002", "platform": "x", "case_id": "fr-cap", "actor_id": "x:u1",
        "url": "https://x.com/pub1/status/3002",
        "created_ms": normalize("2026-03-02T10:00:00Z")[0], "created_iso": "2026-03-02T10:00:00Z",
        "text": "Low likes", "metrics_json": {"likes": 5},
        "media_remote_json": ["https://pbs.twimg.com/low.jpg"], "discovered_by": "forward_quote",
    })
    upsert_post(conn, {
        "post_id": "x:3003", "platform": "x", "case_id": "fr-cap", "actor_id": "x:u1",
        "url": "https://x.com/pub1/status/3003",
        "created_ms": normalize("2026-03-02T10:10:00Z")[0], "created_iso": "2026-03-02T10:10:00Z",
        "text": "Top likes", "metrics_json": {"likes": 500},
        "media_remote_json": ["https://pbs.twimg.com/top.jpg"], "discovered_by": "forward_quote",
    })

    s5_calls = []

    def fake_s5_save(c, post_id, img_urls, media_dir=None, raw_dir=None):
        s5_calls.append(post_id)
        return f"data/media/{post_id.replace(':', '_')}.jpg"

    monkeypatch.setattr("collector.s5_forward_x.save_first_image", fake_s5_save)
    _download_top_amplifier_media(conn, "fr-cap", raw_dir=raw_dir, media_dir=media_dir)
    assert s5_calls == ["x:3003"]
    assert get_post(conn, "x:3003")["media_local_path"] == "data/media/x_3003.jpg"
    assert get_post(conn, "x:3002")["media_local_path"] is None


def test_parse_article_html_skips_pdf_and_js_wall():
    from collector.s4_sources import parse_article_html

    pdf = parse_article_html("%PDF-1.7\n%\xe2\xe3\n526 0 obj", "https://x.fr/files/2024_fiche_circulaires.pdf")
    assert pdf["title"] == "PDF document: 2024 fiche circulaires"
    assert "%PDF" not in pdf["text"]

    wall = parse_article_html("<html><title>This website requires JS enabled and cookies</title></html>", "https://x.fr/loi")
    assert wall["title"] == "" and wall["text"] == ""
