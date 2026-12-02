"""Vigie citizen sentinel-network engine (M1 + M2 + M3)."""

import json
from pathlib import Path
from typing import Any, Dict, Optional

import yaml

ROOT_DIR = Path(__file__).resolve().parent.parent
DEFAULT_CONFIG_PATH = Path(__file__).resolve().parent / "config.yaml"


def load_vigie_config(path: Optional[Path] = None) -> Dict[str, Any]:
    """Load Vigie thresholds and simulation configuration from YAML."""
    cfg_path = path or DEFAULT_CONFIG_PATH
    with cfg_path.open("r", encoding="utf-8") as fh:
        return yaml.safe_load(fh)


def load_case_evidence(case_id: str, root_dir: Path = ROOT_DIR) -> Dict[str, Any]:
    """Load exported case graph JSON from exports/, falling back to viewer/public/exports/."""
    primary = root_dir / "exports" / f"{case_id}.graph.json"
    fallback = root_dir / "viewer" / "public" / "exports" / f"{case_id}.graph.json"
    target = primary if primary.exists() else fallback
    if not target.exists():
        raise FileNotFoundError(
            f"Case evidence {case_id!r} not found at {primary} or {fallback}"
        )
    return json.loads(target.read_text(encoding="utf-8"))
