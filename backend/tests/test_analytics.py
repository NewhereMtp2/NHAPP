from __future__ import annotations

import logging

from app.core.analytics import track


def test_track_emits_event(caplog) -> None:
    with caplog.at_level(logging.INFO, logger="app.analytics"):
        track("signup_completed", {"plan": "monthly"})
    records = [r for r in caplog.records if r.name == "app.analytics"]
    assert records, "track() should emit an analytics log record"
    fields = records[-1].extra_fields  # type: ignore[attr-defined]
    assert fields["event"] == "signup_completed"
    assert fields["props"] == {"plan": "monthly"}


def test_track_defaults_props_to_empty() -> None:
    # Should not raise without props.
    track("home_viewed")
