"""User stories — editing an event's occurrences (add / remove-if-empty, ADR-031)."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest

from app.db.seed import seed_categories
from app.models.participant import EventParticipant

pytestmark = pytest.mark.story


def _body(city_id, title):
    return {
        "title": title,
        "city_id": str(city_id),
        "category_slugs": ["concert"],
        "primary_category_slug": "concert",
        "recurrence_type": "none",
        "start_at": (datetime.now(UTC) + timedelta(days=7)).isoformat(),
        "status": "published",
    }


def test_story_admin_edits_event_occurrences(
    client, db, make_city, make_user, grant_role, auth_headers
):
    """Admin : sur un event existant, j'ajoute une date, j'en retire une vide ; mais retirer une
    date avec des inscrits est refusé (409), et vider toutes les dates est refusé (422)."""
    seed_categories(db)
    city = make_city()
    admin = make_user("occ-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    head = auth_headers(admin)

    created = client.post("/events", headers=head, json=_body(city.id, "Atelier"))
    assert created.status_code == 201
    detail = created.json()
    occ1 = detail["occurrences"][0]["id"]
    d2 = (datetime.now(UTC) + timedelta(days=14)).isoformat()
    d3 = (datetime.now(UTC) + timedelta(days=21)).isoformat()
    event_id = detail["id"]

    # Ajout d'une 2e date (on garde occ1 par son id, on ajoute une date sans id).
    add = client.patch(
        f"/events/{event_id}",
        headers=head,
        json={"occurrences": [{"id": occ1}, {"start_at": d2}]},
    )
    assert add.status_code == 200
    occs = add.json()["occurrences"]
    assert len(occs) == 2

    # Retrait d'une date vide (on retire la 2e date en l'omettant) → il reste occ1.
    rm = client.patch(f"/events/{event_id}", headers=head, json={"occurrences": [{"id": occ1}]})
    assert rm.status_code == 200
    assert [o["id"] for o in rm.json()["occurrences"]] == [occ1]

    # Un inscrit sur occ1 → retirer occ1 est refusé (409).
    db.add(EventParticipant(occurrence_id=occ1, display_name="Member", status="registered"))
    db.flush()
    denied = client.patch(
        f"/events/{event_id}", headers=head, json={"occurrences": [{"start_at": d3}]}
    )
    assert denied.status_code == 409 and denied.json()["code"] == "occurrence_has_participants"

    # Vider toutes les dates est refusé (un event garde >= 1 occurrence).
    empty = client.patch(f"/events/{event_id}", headers=head, json={"occurrences": []})
    assert empty.status_code == 422 and empty.json()["code"] == "event_requires_occurrence"

    # occ1 (avec inscrit) expose participant_count = 1 dans le détail.
    final = client.get(f"/events/{detail['slug']}", headers=head).json()
    occ1_resp = next(o for o in final["occurrences"] if o["id"] == occ1)
    assert occ1_resp["participant_count"] == 1
