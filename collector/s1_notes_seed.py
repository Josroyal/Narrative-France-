"""Step 1: Filter Community Notes TSV dumps into ranked data/candidates.csv."""

import argparse
import glob
import json
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlparse

from langdetect import DetectorFactory, LangDetectException, detect
import pandas as pd

from collector import load_config, resolve_path
from collector.timeutil import normalize
from collector.urls import extract_urls

DetectorFactory.seed = 0

FRENCH_DOMAINS = {
    "lemonde.fr",
    "francetvinfo.fr",
    "liberation.fr",
    "lefigaro.fr",
    "afp.com",
    "bfmtv.com",
    "20minutes.fr",
    "ouest-france.fr",
    "gouv.fr",
    "service-public.fr",
    "france24.com",
    "rfi.fr",
    "mediapart.fr",
    "leparisien.fr",
    "lexpress.fr",
    "lepoint.fr",
    "marianne.net",
    "huffingtonpost.fr",
    "publicsenat.fr",
    "assemblee-nationale.fr",
    "senat.fr",
    "insee.fr",
}

FACTCHECK_PATTERNS = (
    "wikipedia.org",
    "factuel.afp.com",
    "snopes.com",
    "politifact.com",
    "factcheck.org",
    "fullfact.org",
    "reuters.com/fact-check",
    "lemonde.fr/les-decodeurs",
    "liberation.fr/checknews",
    "francetvinfo.fr/vrai-ou-fake",
    "20minutes.fr/fake_off",
    "checknews.fr",
    "hoaxbuster.com",
)


def _is_french_domain(url: str) -> bool:
    try:
        host = (urlparse(url).hostname or "").lower()
    except ValueError:
        return False
    if host.endswith(".fr"):
        return True
    return any(host == d or host.endswith("." + d) for d in FRENCH_DOMAINS)


def _is_factcheck_or_wiki(url: str) -> bool:
    lowered = url.lower()
    return any(pat in lowered for pat in FACTCHECK_PATTERNS)


def _detect_lang(text: str) -> str:
    if not text or len(text.strip()) < 15:
        return "unknown"
    try:
        return detect(text)
    except LangDetectException:
        return "unknown"


def find_notes_files(notes_dir: Path) -> Tuple[List[Path], List[Path]]:
    """Locate notes-*.tsv and noteStatusHistory-*.tsv files in notes_dir."""
    notes_files = sorted(Path(p) for p in glob.glob(str(notes_dir / "notes-*.tsv")))
    status_files = sorted(Path(p) for p in glob.glob(str(notes_dir / "noteStatusHistory-*.tsv")))
    return notes_files, status_files


def score_candidate(lang: str, urls: List[str], row: pd.Series) -> int:
    """Compute candidate score per §6 Step 1."""
    score = 0
    if lang == "fr":
        score += 3
    if any(_is_french_domain(u) for u in urls):
        score += 2
    if bool(row.get("misleadingMissingImportantContext", 0)) or bool(
        row.get("misleadingOutdatedInformation", 0)
    ):
        score += 2
    if len(urls) > 1:
        score += min(3, len(urls) - 1)
    if len(urls) == 1 and _is_factcheck_or_wiki(urls[0]):
        score -= 2
    return score


def process_notes(
    notes_paths: List[Path],
    status_paths: List[Path],
    out_csv: Path,
    notes_since: str = "2025-01-01",
    top_n: int = 100,
    french_only: bool = True,
) -> pd.DataFrame:
    """Filter, score, and write top Community Notes candidates."""
    notes_dfs = [pd.read_csv(p, sep="\t", dtype={"noteId": str, "tweetId": str}, low_memory=False) for p in notes_paths]
    status_dfs = [pd.read_csv(p, sep="\t", dtype={"noteId": str}, low_memory=False) for p in status_paths]

    notes_df = pd.concat(notes_dfs, ignore_index=True)
    status_df = pd.concat(status_dfs, ignore_index=True)

    print("notes columns:", list(notes_df.columns))
    print("noteStatusHistory columns:", list(status_df.columns))

    # Filter status history: CURRENTLY_RATED_HELPFUL
    helpful = status_df[status_df["currentStatus"] == "CURRENTLY_RATED_HELPFUL"][
        ["noteId", "currentStatus", "timestampMillisOfFirstNonNMRStatus"]
    ].drop_duplicates(subset=["noteId"])

    merged = notes_df.merge(helpful, on="noteId", how="inner")

    # Misleading classification (exclude NOT_MISLEADING)
    if "classification" in merged.columns:
        cls_s = merged["classification"].astype(str).str.upper()
        merged = merged[cls_s.str.contains("MISINFORMED|MISLEADING", na=False) & ~cls_s.str.contains("NOT_MISLEADING", na=False)]

    # Date window filter
    since_ms, _ = normalize(notes_since)
    merged["createdAtMillis"] = pd.to_numeric(merged["createdAtMillis"], errors="coerce")
    merged = merged[merged["createdAtMillis"] >= since_ms]

    # Extract URLs from summary
    merged["summary"] = merged["summary"].fillna("").astype(str)
    merged["cited_urls_list"] = merged["summary"].apply(extract_urls)
    merged = merged[merged["cited_urls_list"].apply(len) >= 1].copy()

    if merged.empty:
        out_df = pd.DataFrame(
            columns=["note_id", "tweet_id", "tweet_url", "created_iso", "lang", "score", "cited_urls", "summary"]
        )
        out_csv.parent.mkdir(parents=True, exist_ok=True)
        out_df.to_csv(out_csv, index=False)
        return out_df

    merged["lang"] = merged["summary"].apply(_detect_lang)
    merged["has_fr_domain"] = merged["cited_urls_list"].apply(
        lambda urls: any(_is_french_domain(u) for u in urls)
    )
    if french_only:
        fr_mask = (merged["lang"] == "fr") | merged["has_fr_domain"]
        fr_df = merged[fr_mask]
        if len(fr_df) >= 3:
            merged = fr_df
        else:
            # Fall back to English only if fewer than 3 French candidates exist
            merged = merged[fr_mask | (merged["lang"] == "en")]

    merged["score"] = merged.apply(
        lambda r: score_candidate(r["lang"], r["cited_urls_list"], r), axis=1
    )
    merged["created_iso"] = merged["createdAtMillis"].apply(lambda ms: normalize(int(ms))[1])

    merged = merged.sort_values(by=["score", "createdAtMillis"], ascending=[False, False]).head(top_n)

    out_df = pd.DataFrame(
        {
            "note_id": merged["noteId"].astype(str),
            "tweet_id": merged["tweetId"].astype(str),
            "tweet_url": "https://x.com/i/web/status/" + merged["tweetId"].astype(str),
            "created_iso": merged["created_iso"],
            "lang": merged["lang"],
            "score": merged["score"],
            "cited_urls": merged["cited_urls_list"].apply(lambda u: json.dumps(u, ensure_ascii=False)),
            "summary": merged["summary"],
        }
    )

    out_csv.parent.mkdir(parents=True, exist_ok=True)
    out_df.to_csv(out_csv, index=False)
    print(f"Wrote {len(out_df)} candidates to {out_csv}")
    return out_df


def load_note_metadata(note_id: str, notes_dir: Optional[Path] = None) -> Optional[Dict[str, Any]]:
    """Look up a specific note_id in notes-*.tsv and noteStatusHistory-*.tsv."""
    if notes_dir is None:
        cfg = load_config()
        notes_dir = resolve_path(cfg["paths"]["notes_dir"])
    notes_paths, status_paths = find_notes_files(notes_dir)
    if not notes_paths:
        return None

    note_row = None
    for p in notes_paths:
        df = pd.read_csv(p, sep="\t", dtype={"noteId": str, "tweetId": str}, low_memory=False)
        hit = df[df["noteId"] == str(note_id)]
        if not hit.empty:
            note_row = hit.iloc[0].to_dict()
            break
    if note_row is None:
        return None

    first_shown_ms = None
    for p in status_paths:
        df = pd.read_csv(p, sep="\t", dtype={"noteId": str}, low_memory=False)
        hit = df[df["noteId"] == str(note_id)]
        if not hit.empty:
            val = hit.iloc[0].get("timestampMillisOfFirstNonNMRStatus")
            if pd.notna(val):
                first_shown_ms = int(float(val))
            break

    misleading_flags = {
        k: int(note_row[k])
        for k in note_row
        if k.startswith("misleading") and pd.notna(note_row[k])
    }
    summary = str(note_row.get("summary") or "")
    urls = extract_urls(summary)
    created_ms = int(float(note_row["createdAtMillis"])) if pd.notna(note_row.get("createdAtMillis")) else None

    return {
        "note_id": str(note_id),
        "tweet_id": str(note_row.get("tweetId") or ""),
        "note_text": summary,
        "note_urls": urls,
        "note_classification": {"classification": note_row.get("classification"), **misleading_flags},
        "note_created_ms": created_ms,
        "note_first_shown_ms": first_shown_ms,
        "language": _detect_lang(summary),
    }


def main() -> None:
    cfg = load_config()
    parser = argparse.ArgumentParser(description="Filter Community Notes TSV files into candidates.csv")
    parser.add_argument("--notes-dir", default=cfg["paths"]["notes_dir"], help="Directory with notes-*.tsv")
    parser.add_argument("--out", default=cfg["paths"]["candidates_csv"], help="Output CSV path")
    parser.add_argument("--since", default=cfg["date_windows"]["notes_since"], help="Min note date YYYY-MM-DD")
    parser.add_argument("--top", type=int, default=100, help="Number of top candidates to write")
    args = parser.parse_args()

    notes_dir = resolve_path(args.notes_dir)
    notes_paths, status_paths = find_notes_files(notes_dir)
    if not notes_paths or not status_paths:
        raise SystemExit(
            f"Missing notes-*.tsv or noteStatusHistory-*.tsv in {notes_dir}. "
            "Download them manually from X Community Notes and place them there."
        )
    process_notes(
        notes_paths,
        status_paths,
        resolve_path(args.out),
        notes_since=args.since,
        top_n=args.top,
    )


if __name__ == "__main__":
    main()
