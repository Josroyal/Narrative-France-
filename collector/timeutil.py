"""Timestamp normalization utilities: every timestamp -> (epoch_ms, iso_utc)."""

from datetime import datetime, timezone
import re
from typing import Tuple, Union

_GDELT_RE = re.compile(r"^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$")
_DATE_ONLY_RE = re.compile(r"^(\d{4})-(\d{2})-(\d{2})$")
_NUM_RE = re.compile(r"^-?\d+(?:\.\d+)?$")


def _to_utc_tuple(dt: datetime) -> Tuple[int, str]:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    else:
        dt = dt.astimezone(timezone.utc)
    epoch_ms = int(round(dt.timestamp() * 1000))
    iso_utc = dt.strftime("%Y-%m-%dT%H:%M:%SZ")
    return epoch_ms, iso_utc


def normalize(value: Union[str, int, float, datetime]) -> Tuple[int, str]:
    """Normalize a timestamp into (epoch_ms, iso_utc).

    Supports:
    - datetime objects
    - Epoch seconds or milliseconds (int, float, or numeric string)
    - X legacy format: 'Wed Nov 18 10:05:00 +0000 2026'
    - ISO-8601 with or without offset (including trailing 'Z')
    - GDELT format: 'YYYYMMDDHHMMSS'
    - Date-only format: 'YYYY-MM-DD'
    """
    if value is None or (isinstance(value, str) and not value.strip()):
        raise ValueError("Empty timestamp value")

    if isinstance(value, datetime):
        return _to_utc_tuple(value)

    if isinstance(value, (int, float)) and not isinstance(value, bool):
        num = float(value)
        # Heuristic: >= 1e12 is milliseconds, otherwise seconds
        if abs(num) >= 1e12:
            dt = datetime.fromtimestamp(num / 1000.0, tz=timezone.utc)
        else:
            dt = datetime.fromtimestamp(num, tz=timezone.utc)
        return _to_utc_tuple(dt)

    s = str(value).strip()

    m_gdelt = _GDELT_RE.match(s)
    if m_gdelt:
        y, mo, d, h, mi, sec = map(int, m_gdelt.groups())
        return _to_utc_tuple(datetime(y, mo, d, h, mi, sec, tzinfo=timezone.utc))

    if _NUM_RE.match(s):
        return normalize(float(s))

    m_date = _DATE_ONLY_RE.match(s)
    if m_date:
        y, mo, d = map(int, m_date.groups())
        return _to_utc_tuple(datetime(y, mo, d, 0, 0, 0, tzinfo=timezone.utc))

    # X legacy format: "Wed Nov 18 10:05:00 +0000 2026"
    try:
        dt = datetime.strptime(s, "%a %b %d %H:%M:%S %z %Y")
        return _to_utc_tuple(dt)
    except ValueError:
        pass

    # ISO-8601 (Python 3.9 fromisoformat does not accept trailing 'Z')
    iso_s = s[:-1] + "+00:00" if s.endswith("Z") else s
    try:
        dt = datetime.fromisoformat(iso_s)
        return _to_utc_tuple(dt)
    except ValueError:
        pass

    # Fallback common datetime formats
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y/%m/%d %H:%M:%S", "%Y-%m-%d %H:%M:%S%z"):
        try:
            dt = datetime.strptime(s, fmt)
            return _to_utc_tuple(dt)
        except ValueError:
            continue

    raise ValueError(f"Unrecognized timestamp format: {value!r}")
