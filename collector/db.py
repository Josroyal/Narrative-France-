"""SQLite schema and database helpers for Narrative Observatory France."""

import json
from pathlib import Path
import sqlite3
from typing import Any, Dict, List, Optional

from collector import load_config, resolve_path

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS cases (
  case_id TEXT PRIMARY KEY,
  title TEXT,
  seed_tweet_id TEXT,
  note_id TEXT,
  note_text TEXT,
  note_urls_json TEXT,
  note_classification_json TEXT,
  note_created_ms INTEGER,
  note_first_shown_ms INTEGER,
  language TEXT,
  status TEXT
);

CREATE TABLE IF NOT EXISTS posts (
  post_id TEXT PRIMARY KEY,
  platform TEXT,
  case_id TEXT,
  actor_id TEXT,
  url TEXT,
  created_ms INTEGER,
  created_iso TEXT,
  text TEXT,
  lang TEXT,
  metrics_json TEXT,
  quoted_id TEXT,
  reply_to_id TEXT,
  conversation_id TEXT,
  outbound_urls_json TEXT,
  media_remote_json TEXT,
  media_local_path TEXT,
  has_community_note INTEGER,
  discovered_by TEXT,
  discovery_order INTEGER,
  raw_ref TEXT
);

CREATE TABLE IF NOT EXISTS actors (
  actor_id TEXT PRIMARY KEY,
  platform TEXT,
  handle TEXT,
  display_name TEXT,
  followers INTEGER,
  is_media_or_public INTEGER,
  raw_ref TEXT
);

CREATE TABLE IF NOT EXISTS edges (
  edge_id TEXT PRIMARY KEY,
  case_id TEXT,
  source_id TEXT,
  target_id TEXT,
  edge_type TEXT,
  delta_t_ms INTEGER,
  confidence REAL,
  evidence TEXT
);

CREATE TABLE IF NOT EXISTS fetch_log (
  kind TEXT,
  key TEXT,
  status TEXT,
  http_status INTEGER,
  raw_path TEXT,
  fetched_iso TEXT,
  account TEXT,
  PRIMARY KEY (kind, key)
);
"""


def get_connection(db_path: Optional[Path] = None) -> sqlite3.Connection:
    """Open a SQLite connection and ensure schema is initialized."""
    if db_path is None:
        cfg = load_config()
        db_path = resolve_path(cfg["paths"]["db_path"])
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    conn.executescript(SCHEMA_SQL)
    return conn


def init_db(db_path: Optional[Path] = None) -> sqlite3.Connection:
    """Alias for get_connection that initializes the database schema."""
    return get_connection(db_path)


def _json_dumps(val: Any) -> Optional[str]:
    if val is None:
        return None
    if isinstance(val, str):
        return val
    return json.dumps(val, ensure_ascii=False)


def upsert_case(conn: sqlite3.Connection, row: Dict[str, Any]) -> None:
    """Insert or update a case row."""
    conn.execute(
        """
        INSERT INTO cases (
          case_id, title, seed_tweet_id, note_id, note_text,
          note_urls_json, note_classification_json, note_created_ms,
          note_first_shown_ms, language, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(case_id) DO UPDATE SET
          title = excluded.title,
          seed_tweet_id = excluded.seed_tweet_id,
          note_id = excluded.note_id,
          note_text = excluded.note_text,
          note_urls_json = excluded.note_urls_json,
          note_classification_json = excluded.note_classification_json,
          note_created_ms = excluded.note_created_ms,
          note_first_shown_ms = excluded.note_first_shown_ms,
          language = excluded.language,
          status = COALESCE(excluded.status, cases.status)
        """,
        (
            row["case_id"],
            row.get("title"),
            row.get("seed_tweet_id"),
            row.get("note_id"),
            row.get("note_text"),
            _json_dumps(row.get("note_urls_json")),
            _json_dumps(row.get("note_classification_json")),
            row.get("note_created_ms"),
            row.get("note_first_shown_ms"),
            row.get("language"),
            row.get("status", "new"),
        ),
    )
    conn.commit()


def update_case_status(conn: sqlite3.Connection, case_id: str, status: str) -> None:
    """Update the status column of a case."""
    conn.execute("UPDATE cases SET status = ? WHERE case_id = ?", (status, case_id))
    conn.commit()


def get_case(conn: sqlite3.Connection, case_id: str) -> Optional[Dict[str, Any]]:
    """Fetch a single case row as a dict."""
    cur = conn.execute("SELECT * FROM cases WHERE case_id = ?", (case_id,))
    r = cur.fetchone()
    return dict(r) if r else None


def upsert_actor(conn: sqlite3.Connection, row: Dict[str, Any]) -> None:
    """Insert or update an actor row, preserving richer fields if already present."""
    conn.execute(
        """
        INSERT INTO actors (
          actor_id, platform, handle, display_name, followers,
          is_media_or_public, raw_ref
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(actor_id) DO UPDATE SET
          platform = COALESCE(excluded.platform, actors.platform),
          handle = COALESCE(excluded.handle, actors.handle),
          display_name = COALESCE(excluded.display_name, actors.display_name),
          followers = COALESCE(excluded.followers, actors.followers),
          is_media_or_public = MAX(COALESCE(excluded.is_media_or_public, 0), COALESCE(actors.is_media_or_public, 0)),
          raw_ref = COALESCE(excluded.raw_ref, actors.raw_ref)
        """,
        (
            row["actor_id"],
            row.get("platform"),
            row.get("handle"),
            row.get("display_name"),
            row.get("followers"),
            int(row.get("is_media_or_public") or 0),
            row.get("raw_ref"),
        ),
    )
    conn.commit()


def next_discovery_order(conn: sqlite3.Connection) -> int:
    """Return the next global discovery_order integer (0 if no posts yet)."""
    cur = conn.execute("SELECT MAX(discovery_order) AS m FROM posts")
    row = cur.fetchone()
    m = row["m"] if row else None
    return 0 if m is None else int(m) + 1


def upsert_post(conn: sqlite3.Connection, row: Dict[str, Any]) -> None:
    """Insert or update a post row, keeping earliest case_id and discovery_order."""
    order = row.get("discovery_order")
    if order is None:
        existing = get_post(conn, row["post_id"])
        order = existing["discovery_order"] if existing else next_discovery_order(conn)

    conn.execute(
        """
        INSERT INTO posts (
          post_id, platform, case_id, actor_id, url, created_ms, created_iso,
          text, lang, metrics_json, quoted_id, reply_to_id, conversation_id,
          outbound_urls_json, media_remote_json, media_local_path,
          has_community_note, discovered_by, discovery_order, raw_ref
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(post_id) DO UPDATE SET
          platform = COALESCE(excluded.platform, posts.platform),
          case_id = COALESCE(posts.case_id, excluded.case_id),
          actor_id = COALESCE(excluded.actor_id, posts.actor_id),
          url = COALESCE(excluded.url, posts.url),
          created_ms = COALESCE(excluded.created_ms, posts.created_ms),
          created_iso = COALESCE(excluded.created_iso, posts.created_iso),
          text = CASE WHEN excluded.text IS NOT NULL AND length(excluded.text) > 0 THEN excluded.text ELSE posts.text END,
          lang = COALESCE(excluded.lang, posts.lang),
          metrics_json = COALESCE(excluded.metrics_json, posts.metrics_json),
          quoted_id = COALESCE(excluded.quoted_id, posts.quoted_id),
          reply_to_id = COALESCE(excluded.reply_to_id, posts.reply_to_id),
          conversation_id = COALESCE(excluded.conversation_id, posts.conversation_id),
          outbound_urls_json = COALESCE(excluded.outbound_urls_json, posts.outbound_urls_json),
          media_remote_json = COALESCE(excluded.media_remote_json, posts.media_remote_json),
          media_local_path = COALESCE(excluded.media_local_path, posts.media_local_path),
          has_community_note = MAX(COALESCE(posts.has_community_note, 0), COALESCE(excluded.has_community_note, 0)),
          discovered_by = COALESCE(posts.discovered_by, excluded.discovered_by),
          discovery_order = COALESCE(posts.discovery_order, excluded.discovery_order),
          raw_ref = COALESCE(excluded.raw_ref, posts.raw_ref)
        """,
        (
            row["post_id"],
            row.get("platform"),
            row.get("case_id"),
            row.get("actor_id"),
            row.get("url"),
            row.get("created_ms"),
            row.get("created_iso"),
            row.get("text"),
            row.get("lang"),
            _json_dumps(row.get("metrics_json")),
            row.get("quoted_id"),
            row.get("reply_to_id"),
            row.get("conversation_id"),
            _json_dumps(row.get("outbound_urls_json")),
            _json_dumps(row.get("media_remote_json")),
            row.get("media_local_path"),
            int(row.get("has_community_note") or 0),
            row.get("discovered_by"),
            order,
            row.get("raw_ref"),
        ),
    )
    conn.commit()


def get_post(conn: sqlite3.Connection, post_id: str) -> Optional[Dict[str, Any]]:
    """Fetch a single post row as a dict."""
    cur = conn.execute("SELECT * FROM posts WHERE post_id = ?", (post_id,))
    r = cur.fetchone()
    return dict(r) if r else None


def get_case_posts(conn: sqlite3.Connection, case_id: str) -> List[Dict[str, Any]]:
    """Fetch all posts belonging to a case."""
    cur = conn.execute(
        "SELECT * FROM posts WHERE case_id = ? ORDER BY discovery_order ASC",
        (case_id,),
    )
    return [dict(r) for r in cur.fetchall()]


def upsert_edge(conn: sqlite3.Connection, row: Dict[str, Any]) -> None:
    """Insert or update an edge row."""
    conn.execute(
        """
        INSERT INTO edges (
          edge_id, case_id, source_id, target_id, edge_type,
          delta_t_ms, confidence, evidence
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(edge_id) DO UPDATE SET
          case_id = excluded.case_id,
          source_id = excluded.source_id,
          target_id = excluded.target_id,
          edge_type = excluded.edge_type,
          delta_t_ms = excluded.delta_t_ms,
          confidence = excluded.confidence,
          evidence = excluded.evidence
        """,
        (
            row["edge_id"],
            row.get("case_id"),
            row["source_id"],
            row["target_id"],
            row["edge_type"],
            row.get("delta_t_ms"),
            row.get("confidence", 1.0),
            row.get("evidence"),
        ),
    )
    conn.commit()


def get_fetch_log(conn: sqlite3.Connection, kind: str, key: str) -> Optional[Dict[str, Any]]:
    """Return fetch_log entry for (kind, key) if present."""
    cur = conn.execute(
        "SELECT * FROM fetch_log WHERE kind = ? AND key = ?", (kind, key)
    )
    r = cur.fetchone()
    return dict(r) if r else None


def log_fetch(
    conn: sqlite3.Connection,
    kind: str,
    key: str,
    status: str,
    http_status: Optional[int],
    raw_path: Optional[str],
    fetched_iso: str,
    account: Optional[str] = None,
) -> None:
    """Insert or update a fetch_log entry."""
    conn.execute(
        """
        INSERT INTO fetch_log (kind, key, status, http_status, raw_path, fetched_iso, account)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(kind, key) DO UPDATE SET
          status = excluded.status,
          http_status = excluded.http_status,
          raw_path = excluded.raw_path,
          fetched_iso = excluded.fetched_iso,
          account = excluded.account
        """,
        (kind, key, status, http_status, raw_path, fetched_iso, account),
    )
    conn.commit()
