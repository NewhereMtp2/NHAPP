"""Recurrence presets and bounded occurrence generation (ADR-031).

A non-recurring event yields exactly one occurrence. weekly/monthly events generate
occurrences from `start_at` up to min(recurrence_until, horizon). The extension job
(stub) re-runs this as the horizon rolls forward.
"""

from __future__ import annotations

import secrets
from datetime import UTC, datetime, timedelta

from app.core.config import get_settings

RECURRENCE_TYPES = ("none", "weekly", "monthly")


def _add_months(dt: datetime, months: int) -> datetime:
    month_index = dt.month - 1 + months
    year = dt.year + month_index // 12
    month = month_index % 12 + 1
    # Clamp day to the last valid day of the target month.
    for day in (dt.day, 28, 29, 30, 31):
        try:
            return dt.replace(year=year, month=month, day=min(day, dt.day))
        except ValueError:
            continue
    return dt.replace(year=year, month=month, day=28)


def generate_occurrence_starts(
    start_at: datetime,
    recurrence_type: str,
    recurrence_until: datetime | None = None,
    *,
    now: datetime | None = None,
    horizon_days: int | None = None,
) -> list[datetime]:
    """Return the list of occurrence start datetimes for an event definition."""
    if recurrence_type not in RECURRENCE_TYPES:
        raise ValueError(f"Unknown recurrence_type: {recurrence_type}")
    if recurrence_type == "none":
        return [start_at]

    now = now or datetime.now(UTC)
    horizon_days = horizon_days or get_settings().occurrence_horizon_days
    horizon_end = now + timedelta(days=horizon_days)
    end = min(recurrence_until, horizon_end) if recurrence_until else horizon_end

    starts: list[datetime] = []
    current = start_at
    # Safety bound to avoid runaway loops on bad input.
    for _ in range(366):
        if current > end:
            break
        starts.append(current)
        if recurrence_type == "weekly":
            current = current + timedelta(weeks=1)
        else:  # monthly
            current = _add_months(current, 1)
    return starts or [start_at]


def new_checkin_code() -> str:
    """Opaque per-occurrence code encoded in the check-in QR (ADR-023)."""
    return secrets.token_urlsafe(9)
