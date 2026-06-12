"""User stories — event content translations stay in sync with the source (ADR-022).

Anchored to 08-acceptance-tests.md: "Editing the event definition updates all occurrences
(and regenerates translations)."
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select

from app.db.seed import seed_categories
from app.models.translation import ContentTranslation

pytestmark = pytest.mark.story


def _translations(db, event_id, field):
    return {
        t.locale: t.text
        for t in db.execute(
            select(ContentTranslation).where(
                ContentTranslation.entity_type == "event",
                ContentTranslation.entity_id == event_id,
                ContentTranslation.field == field,
            )
        ).scalars()
    }


def test_story_admin_edits_event_and_translations_follow(
    client, db, make_city, make_user, grant_role, auth_headers
):
    """Admin : je crée puis renomme un événement ; ses traductions en/es sont générées à la
    création et régénérées pour refléter le nouveau titre, sans doublon si je ré-édite."""
    seed_categories(db)
    city = make_city()
    admin = make_user("translate-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    headers = auth_headers(admin)

    detail = client.post(
        "/events",
        headers=headers,
        json={
            "title": "Soirée jazz",
            "description": "Au bord du canal",
            "city_id": str(city.id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": (datetime.now(UTC) + timedelta(days=5)).isoformat(),
            "status": "published",
        },
    ).json()
    event_id = uuid.UUID(detail["id"])

    # Création : les deux locales non-source (fr) sont générées via le stub LLM ([xx] texte).
    titles = _translations(db, event_id, "title")
    assert titles == {"en": "[en] Soirée jazz", "es": "[es] Soirée jazz"}
    assert _translations(db, event_id, "description") == {
        "en": "[en] Au bord du canal",
        "es": "[es] Au bord du canal",
    }

    # Édition du titre → régénération.
    client.patch(
        f"/events/{event_id}",
        headers=headers,
        json={"title": "Soirée blues"},
    )
    db.expire_all()
    assert _translations(db, event_id, "title") == {
        "en": "[en] Soirée blues",
        "es": "[es] Soirée blues",
    }
    # La description, non modifiée, reste inchangée.
    assert _translations(db, event_id, "description") == {
        "en": "[en] Au bord du canal",
        "es": "[es] Au bord du canal",
    }

    # Ré-éditer avec le même titre ne crée pas de doublon (idempotent : 2 lignes par champ).
    client.patch(f"/events/{event_id}", headers=headers, json={"title": "Soirée folk"})
    db.expire_all()
    rows = list(
        db.execute(
            select(ContentTranslation).where(
                ContentTranslation.entity_type == "event",
                ContentTranslation.entity_id == event_id,
                ContentTranslation.field == "title",
            )
        ).scalars()
    )
    assert len(rows) == 2
    assert {r.text for r in rows} == {"[en] Soirée folk", "[es] Soirée folk"}
