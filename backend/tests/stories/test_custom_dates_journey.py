"""User stories — events with explicit, arbitrary occurrence dates (ADR-031).

When the weekly/monthly presets aren't flexible enough (e.g. Mon + Wed + a one-off Friday two
weeks out), the organizer enumerates the exact dates. They become independent occurrences and the
event is stored as non-recurring, so the rolling-horizon job never extends them.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select

from app.core.config import get_settings
from app.db.seed import seed_categories
from app.models.event import EventOccurrence

pytestmark = pytest.mark.story

_INTERNAL = {"X-Internal-Key": get_settings().internal_api_key}


def test_story_admin_creates_event_with_explicit_dates(
    client, db, make_city, make_user, grant_role, auth_headers
):
    """Admin : je crée un événement sur des dates choisies (lun + mer + un vendredi ponctuel) ;
    j'obtiens une occurrence par date, l'événement est non-récurrent, et le job d'horizon n'y
    touche pas."""
    seed_categories(db)
    city = make_city()
    admin = make_user("custom-dates-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")

    base = datetime.now(UTC) + timedelta(days=3)
    dates = [base, base + timedelta(days=2), base + timedelta(days=14)]

    detail = client.post(
        "/events",
        headers=auth_headers(admin),
        json={
            "title": "Atelier sur mesure",
            "city_id": str(city.id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "occurrences": [{"start_at": d.isoformat()} for d in dates],
            "status": "published",
        },
    ).json()

    assert len(detail["occurrences"]) == 3
    assert detail["recurrence_type"] == "none"

    starts = sorted(
        db.execute(
            select(EventOccurrence.start_at).where(
                EventOccurrence.event_id == uuid.UUID(detail["id"])
            )
        ).scalars()
    )
    assert starts == sorted(dates)

    # Le job d'horizon ne traite que les événements récurrents → aucune date recréée.
    res = client.post("/internal/occurrences/extend-horizon", headers=_INTERNAL)
    assert res.status_code == 200 and res.json()["created"] == 0


def test_story_admin_custom_dates_reject_empty(
    client, db, make_city, make_user, grant_role, auth_headers
):
    """Admin : créer un événement sans aucune date (ni start_at ni occurrences) est rejeté (422)."""
    seed_categories(db)
    city = make_city()
    admin = make_user("no-dates-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")

    resp = client.post(
        "/events",
        headers=auth_headers(admin),
        json={
            "title": "Sans date",
            "city_id": str(city.id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "status": "draft",
        },
    )
    assert resp.status_code == 422
