from __future__ import annotations

from datetime import UTC, datetime, timedelta

from app.services.occurrences import generate_occurrence_starts


def test_non_recurring_yields_single_occurrence():
    start = datetime(2026, 7, 1, 18, 0, tzinfo=UTC)
    assert generate_occurrence_starts(start, "none") == [start]


def test_weekly_generates_over_horizon():
    now = datetime(2026, 7, 1, tzinfo=UTC)
    start = now + timedelta(days=1)
    starts = generate_occurrence_starts(start, "weekly", now=now, horizon_days=21)
    # day1, +7, +14 within 21-day horizon
    assert len(starts) == 3
    assert (starts[1] - starts[0]).days == 7


def test_weekly_respects_recurrence_until():
    now = datetime(2026, 7, 1, tzinfo=UTC)
    start = now + timedelta(days=1)
    until = now + timedelta(days=10)
    starts = generate_occurrence_starts(
        start, "weekly", recurrence_until=until, now=now, horizon_days=90
    )
    assert len(starts) == 2  # day1 and day8 only


def test_monthly_advances_by_month():
    now = datetime(2026, 1, 15, tzinfo=UTC)
    start = datetime(2026, 1, 31, 12, 0, tzinfo=UTC)
    starts = generate_occurrence_starts(start, "monthly", now=now, horizon_days=70)
    assert starts[0].month == 1
    assert starts[1].month == 2  # Feb clamps day to 28
    assert starts[1].day == 28
