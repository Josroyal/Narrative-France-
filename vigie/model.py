"""Core immutable-friendly data models for the Vigie sentinel network."""

from dataclasses import dataclass, field
from typing import Any, Dict, FrozenSet, Literal, Optional, Tuple

ConfirmationAction = Literal["confirm", "reclassify", "false_positive"]
VALID_ACTIONS: Tuple[str, ...] = ("confirm", "reclassify", "false_positive")


@dataclass(frozen=True)
class Sentinel:
    id: str
    weight: float
    community: Optional[str] = None
    weight_history: Tuple[Dict[str, Any], ...] = ()
    survey_cluster: Optional[str] = None

    def to_public_dict(self) -> Dict[str, Any]:
        """Serialize sentinel without any ground-truth profile field."""
        return {
            "id": self.id,
            "community": self.community,
            "survey_cluster": self.survey_cluster,
            "weight": round(self.weight, 6),
            "weight_history": list(self.weight_history),
        }


@dataclass(frozen=True)
class VouchEdge:
    u: str
    v: str
    t_ms: int = 0


@dataclass(frozen=True)
class Signal:
    id: str
    title: str
    case_id: Optional[str]
    description: str
    technique_options: Tuple[str, ...]
    is_canary: bool = False
    submitted_t_ms: int = 0

    def to_public_dict(self) -> Dict[str, Any]:
        """Serialize signal for sentinels/export without leaking canary flag directly if omitted."""
        return {
            "id": self.id,
            "title": self.title,
            "case_id": self.case_id,
            "description": self.description,
            "technique_options": list(self.technique_options),
            "submitted_t_ms": self.submitted_t_ms,
        }


@dataclass(frozen=True)
class Confirmation:
    sentinel_id: str
    signal_id: str
    t_ms: int
    action: ConfirmationAction
    technique: Optional[str] = None

    def __post_init__(self) -> None:
        if self.action not in VALID_ACTIONS:
            raise ValueError(f"Unsupported confirmation action: {self.action!r}")
        if self.action in ("confirm", "reclassify") and not self.technique:
            raise ValueError(
                f"technique is required when action={self.action!r} "
                f"(sentinel={self.sentinel_id!r}, signal={self.signal_id!r})"
            )


@dataclass(frozen=True)
class Event:
    t_ms: int
    type: str
    payload: Dict[str, Any] = field(default_factory=dict)
    explain: Optional[str] = None

    def to_dict(self, index: Optional[int] = None) -> Dict[str, Any]:
        out: Dict[str, Any] = {}
        if index is not None:
            out["index"] = index
        out["t_ms"] = self.t_ms
        out["type"] = self.type
        out["payload"] = self.payload
        if self.explain is not None:
            out["explain"] = self.explain
        return out


@dataclass(frozen=True)
class FlaggedCluster:
    id: str
    members: FrozenSet[str]
    reasons: Tuple[str, ...]


@dataclass(frozen=True)
class SignalStatus:
    released: bool = False
    release_t_ms: Optional[int] = None
    time_to_release_ms: Optional[int] = None
    raw_confirmations: int = 0
    effective_weight: float = 0.0
    counted_communities: Tuple[str, ...] = ()
    quarantined_accounts: int = 0
    matched_pairs: Tuple[Tuple[str, str], ...] = ()
