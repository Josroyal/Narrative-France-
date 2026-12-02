"""Onboarding survey validation and deterministic survey clusters (M1 diversity layer).

A survey holds only everyday, non-political answers. Clusters group people whose
answers look alike; they say who is *different*, never who is *separate* (that is
the invite graph's and the coordination audit's job).
"""

from collections import Counter
from dataclasses import dataclass
from typing import Any, Dict, List, Mapping, Sequence, Tuple

CITIES = ("Paris", "Lille", "Lyon", "Bordeaux", "Marseille")
AGE_BANDS = ("18–24", "25–34", "35–49", "50–64", "65+")
WORK = ("student", "education", "health", "retail", "office", "trades", "media", "retired")
RHYTHMS = ("commute", "lunch", "evening")
INTERESTS = ("transit", "health", "sport", "food", "local news", "culture", "weather")

_FIELDS: Tuple[Tuple[str, Tuple[str, ...]], ...] = (
    ("city", CITIES),
    ("age_band", AGE_BANDS),
    ("work", WORK),
    ("rhythm", RHYTHMS),
)


@dataclass(frozen=True)
class Survey:
    city: str
    age_band: str
    work: str
    rhythm: str
    interests: Tuple[str, str]


def parse_survey(raw: Mapping[str, Any]) -> Survey:
    """Validate a raw survey against the allowlist; any other field or value is rejected."""
    expected = {name for name, _ in _FIELDS} | {"interests"}
    keys = set(raw)
    if keys != expected:
        raise ValueError(f"Survey fields must be exactly {sorted(expected)}, got {sorted(keys)}")
    values: Dict[str, str] = {}
    for name, allowed in _FIELDS:
        val = raw[name]
        if val not in allowed:
            raise ValueError(f"Survey {name}={val!r} is not one of {allowed}")
        values[name] = val
    interests = list(raw["interests"])
    if len(interests) != 2 or len(set(interests)) != 2 or any(i not in INTERESTS for i in interests):
        raise ValueError(f"Survey interests must be 2 distinct values from {INTERESTS}, got {interests}")
    ordered = tuple(sorted(interests, key=INTERESTS.index))
    return Survey(interests=ordered, **values)  # type: ignore[arg-type]


def encode(survey: Survey) -> Tuple[float, ...]:
    vec: List[float] = []
    for name, allowed in _FIELDS:
        vec.extend(1.0 if getattr(survey, name) == v else 0.0 for v in allowed)
    vec.extend(1.0 if v in survey.interests else 0.0 for v in INTERESTS)
    return tuple(vec)


def _dist2(a: Sequence[float], b: Sequence[float]) -> float:
    return sum((x - y) ** 2 for x, y in zip(a, b))


def _mode(values: Sequence[str], order: Tuple[str, ...]) -> str:
    counts = Counter(values)
    return max(order, key=lambda v: (counts.get(v, 0), -order.index(v)))


def cluster_surveys(
    surveys: Mapping[str, Survey],
    k: int,
    max_iter: int = 20,
) -> Tuple[Dict[str, str], Dict[str, Dict[str, Any]]]:
    """Deterministic k-means over one-hot survey vectors.

    Returns (sentinel_id -> cluster_id, cluster_id -> {"id", "label", "size"}).
    Seeds are picked farthest-point from the lowest sorted id; every tie goes to the
    lowest id or index, so the same input always yields the same clusters.
    """
    ids = sorted(surveys)
    if not ids:
        return {}, {}
    vecs = [encode(surveys[i]) for i in ids]
    k = max(1, min(k, len(set(vecs))))

    centroids: List[Tuple[float, ...]] = [vecs[0]]
    while len(centroids) < k:
        best_idx, best_d = 0, -1.0
        for idx, v in enumerate(vecs):
            d = min(_dist2(v, c) for c in centroids)
            if d > best_d:
                best_idx, best_d = idx, d
        centroids.append(vecs[best_idx])

    assign: List[int] = []
    for _ in range(max_iter):
        new_assign = [
            min(range(len(centroids)), key=lambda c: (_dist2(v, centroids[c]), c)) for v in vecs
        ]
        if new_assign == assign:
            break
        assign = new_assign
        for c in range(len(centroids)):
            members = [vecs[i] for i, a in enumerate(assign) if a == c]
            if members:
                centroids[c] = tuple(sum(col) / len(members) for col in zip(*members))

    groups: Dict[int, List[str]] = {}
    for sid, a in zip(ids, assign):
        groups.setdefault(a, []).append(sid)
    ordered = sorted(groups.values(), key=lambda members: members[0])

    node_to: Dict[str, str] = {}
    meta: Dict[str, Dict[str, Any]] = {}
    for n, members in enumerate(ordered, start=1):
        cid = f"sc_{n:02d}"
        label = " · ".join(
            _mode([getattr(surveys[m], name) for m in members], allowed)
            for name, allowed in _FIELDS[:3]
        )
        meta[cid] = {"id": cid, "label": label, "size": len(members)}
        for m in members:
            node_to[m] = cid
    return node_to, meta
