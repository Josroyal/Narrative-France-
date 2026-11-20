"""Narrative Observatory France — Phase 1 Collector."""

from pathlib import Path
from typing import Any, Dict, List
import yaml

ROOT_DIR = Path(__file__).resolve().parent.parent


def load_config(config_path: Path = ROOT_DIR / "config.yaml") -> Dict[str, Any]:
    """Load configuration from config.yaml."""
    with open(config_path, "r", encoding="utf-8") as f:
        return yaml.safe_load(f)


def load_cases(cases_path: Path = ROOT_DIR / "cases.yaml") -> List[Dict[str, Any]]:
    """Load hand-picked cases from cases.yaml."""
    if not cases_path.exists():
        return []
    with open(cases_path, "r", encoding="utf-8") as f:
        data = yaml.safe_load(f)
    if isinstance(data, dict):
        return data.get("cases") or []
    if isinstance(data, list):
        return data
    return []


def resolve_path(rel_or_abs: str) -> Path:
    """Resolve a path relative to the repository root if not absolute."""
    p = Path(rel_or_abs)
    return p if p.is_absolute() else ROOT_DIR / p
