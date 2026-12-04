"""User stories — arrival-journey reminders M2/M3/M5/M6 + waitlist (ADR-094).

Anchored on 08-acceptance-tests "Arrival-journey reminders (ADR-094)".
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select

from app.core.config import get_settings
from app.db.seed import seed_categories
from app.models.participant import EventParticipant
from app.models.user import User

pytestmark = pytest.mark.story

_INTERNAL = {"X-Internal-Key": get_settings().internal_api_key}
CONSENT = {"adult_confirmed": True, "terms_accepted": True}


def _run(client) -> dict:
    resp = client.post("/internal/journey-reminders/run", headers=_INTERNAL)
    assert resp.status_code == 200, resp.text
    return resp.json()


def _event(client, db, make_city, make_user, grant_role, auth_headers, *, starts_in, **kw):
    seed_categories(db)
    city = make_city()
    admin = make_user(f"jr-admin-{uuid.uuid4().hex[:6]}@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    detail = client.post(
        "/events",
        headers=auth_headers(admin),
        json={
            "title": "Apéro des nouveaux",
            "city_id": str(city.id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": (datetime.now(UTC) + starts_in).isoformat(),
            "status": "published",
            **kw,
        },
    ).json()
    return detail["occurrences"][0]["id"]


def _register(client, occ_id: str, email: str):
    return client.post(
        f"/public/occurrences/{occ_id}/register",
        json={"name": "Guest", "email": email, "locale": "es", **CONSENT},
    )


def test_story_guest_gets_the_day_before_activation_reminder_once(
    client, db, make_city, make_user, grant_role, auth_headers
):
    """En tant qu'acheteur invité sans compte, la veille de l'événement je reçois une seule fois
    « C'est demain : retrouvez votre billet » ; si j'ai activé mon compte, je ne reçois rien."""
    occ = _event(
        client, db, make_city, make_user, grant_role, auth_headers, starts_in=timedelta(hours=20)
    )
    _register(client, occ, "tomorrow@example.com")

    assert _run(client) == {"M5": 1}
    assert _run(client) == {}  # never twice


def test_story_member_who_left_the_onboarding_gets_one_reminder_a_day(client, db, signup):
    """En tant que membre qui n'a pas fini l'onboarding A1, je reçois la relance J+1 ; un membre
    qui l'a terminé n'en reçoit pas."""
    me = signup("halfway@example.com")
    user = db.execute(select(User).where(User.email == "halfway@example.com")).scalar_one()
    user.created_at = datetime.now(UTC) - timedelta(hours=30)
    db.flush()

    assert _run(client) == {"M2": 1}
    assert _run(client) == {}
    assert me.get("/profile/onboarding").json()["completed"] is False


def test_story_full_event_frees_a_seat_and_the_waitlist_is_told(
    client, db, make_city, make_user, grant_role, auth_headers
):
    """En tant que visiteur sur liste d'attente, quand une place se libère je reçois « Une place
    s'est libérée »."""
    occ = _event(
        client,
        db,
        make_city,
        make_user,
        grant_role,
        auth_headers,
        starts_in=timedelta(days=10),
        capacity=1,
    )
    _register(client, occ, "first@example.com")
    client.post(f"/public/occurrences/{occ}/waitlist", json={"email": "waiting@example.com"})
    assert _run(client) == {}  # still full

    seat = db.execute(
        select(EventParticipant).where(EventParticipant.email == "first@example.com")
    ).scalar_one()
    seat.status = "cancelled"
    db.flush()
    assert _run(client) == {"WAITLIST": 1}
    assert _run(client) == {}


def test_story_participants_are_invited_to_turn_matching_on_from_six(
    client, db, make_city, make_user, grant_role, auth_headers
):
    """En tant que participant, à J-3 d'un événement d'au moins 6 participants, on m'invite à
    activer le matching ; en dessous de 6, rien."""
    occ = _event(
        client, db, make_city, make_user, grant_role, auth_headers, starts_in=timedelta(days=2)
    )
    for i in range(5):
        _register(client, occ, f"p{i}@example.com")
    assert _run(client) == {}

    _register(client, occ, "p5@example.com")
    assert _run(client) == {"M6": 6}


def test_story_guest_unsubscribes_from_the_matching_invitation(
    client, db, make_city, make_user, grant_role, auth_headers
):
    """En tant que participant, l'invitation M6 contient un lien de désinscription ; après l'avoir
    utilisé, je ne la reçois plus. Un lien falsifié est refusé."""
    from app.services.journey_reminders import unsubscribe_token

    occ = _event(
        client, db, make_city, make_user, grant_role, auth_headers, starts_in=timedelta(days=2)
    )
    for i in range(6):
        _register(client, occ, f"u{i}@example.com")

    forged = client.post(
        "/public/journey-unsubscribe", json={"email": "u0@example.com", "t": "nope"}
    )
    assert forged.status_code == 400
    ok = client.post(
        "/public/journey-unsubscribe",
        json={"email": "u0@example.com", "t": unsubscribe_token("u0@example.com")},
    )
    assert ok.status_code == 204

    assert _run(client) == {"M6": 5}  # u0 opted out
