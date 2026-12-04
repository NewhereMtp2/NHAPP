"""User stories — a paid ticket is a first-class admission (participant-first, ADR-024).

A paid buyer becomes an `event_participants` row on payment, exactly like a free registrant: they
can check in, show in the organizer view, and (if opted in + attended) match.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select

from app.db.seed import seed_categories
from app.models.event import EventOccurrence

pytestmark = pytest.mark.story


def _paid_event(actor_or_client, headers_or_none, city_id, db):
    """Create a published paid event; return (occurrence_id, checkin_code)."""
    body = {
        "title": "Soirée payante",
        "city_id": str(city_id),
        "category_slugs": ["concert"],
        "primary_category_slug": "concert",
        "recurrence_type": "none",
        "start_at": (datetime.now(UTC) + timedelta(days=5)).isoformat(),
        "status": "published",
        "is_free": False,
        "price_cents": 1000,
        "currency": "eur",
    }
    if headers_or_none is None:  # an Actor
        detail = actor_or_client.post("/events", body).json()
    else:
        detail = actor_or_client.post("/events", headers=headers_or_none, json=body).json()
    occ_id = detail["occurrences"][0]["id"]
    code = db.execute(
        select(EventOccurrence.checkin_code).where(EventOccurrence.id == uuid.UUID(occ_id))
    ).scalar_one()
    return occ_id, code


def test_story_paid_member_attends(
    client, db, signup, make_city, make_user, grant_role, auth_headers
):
    """Membre : j'achète un billet, il apparaît dans « Mes inscriptions » (payé), et je peux
    check-in au QR — exactement comme une inscription gratuite."""
    seed_categories(db)
    city = make_city()
    admin = make_user("paid-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    occ_id, code = _paid_event(client, auth_headers(admin), city.id, db)

    me = signup("paid-buyer@newhere.io")
    sub = me.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    me.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})

    order = me.post(f"/occurrences/{occ_id}/checkout", {}).json()
    me.post("/dev/stripe/complete", {"kind": "order", "id": order["order_id"]})

    regs = me.get("/me/registrations").json()
    assert any(r["access"] == "paid" and r["occurrence_id"] == occ_id for r in regs)

    chk = me.post(f"/occurrences/{occ_id}/check-in", {"checkin_code": code})
    assert chk.status_code == 200
    assert chk.json()["attendance_status"] == "attended"
    assert chk.json()["checkin_method"] == "qr"


def test_story_admin_marks_paid_attendee_and_invites(
    client, db, actor, make_city, make_user, grant_role
):
    """Organisateur : un acheteur (anonyme, opté pour les rencontres) apparaît dans ma vue de
    présence ; je le marque présent et il devient un participant matchable (token émis)."""
    seed_categories(db)
    city = make_city()
    admin = make_user("paid-admin2@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    a = actor(admin)
    occ_id, _code = _paid_event(a, None, city.id, db)

    order = client.post(
        f"/public/occurrences/{occ_id}/checkout",
        json={
            "adult_confirmed": True,
            "terms_accepted": True,
            "name": "Guest",
            "email": "guest-paid@example.com",
            "match_opt_in": True,
            "matching_consent": True,
        },
    ).json()
    client.post("/dev/stripe/complete", json={"kind": "order", "id": order["order_id"]})

    mv = a.get(f"/occurrences/{occ_id}/manage").json()
    paid = [x for x in mv["attendees"] if x["access"] == "paid"]
    assert len(paid) == 1 and paid[0]["name"] == "Guest"
    participant_id = paid[0]["participant_id"]

    mk = a.post(
        f"/occurrences/{occ_id}/attendance",
        {"participant_id": participant_id, "status": "attended"},
    )
    assert mk.status_code == 200 and mk.json()["attendance_status"] == "attended"

    # Paid, opted in, attended, no account yet → invited to activate their space (ADR-096).
    invites = a.post(f"/occurrences/{occ_id}/match-invites")
    assert invites.status_code == 200 and invites.json()["sent"] == 1


def test_story_two_paid_members_see_each_other_and_match(
    client, db, signup, make_city, make_user, grant_role, auth_headers
):
    """Deux membres achètent un billet (en optant pour les rencontres), se check-in, se voient
    dans les participants, et un intent réciproque crée un match.

    Payant = participant de 1er rang."""
    seed_categories(db)
    city = make_city()
    admin = make_user("paid-admin3@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    occ_id, code = _paid_event(client, auth_headers(admin), city.id, db)

    def paid_attendee(email):
        me = signup(email)
        sub = me.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
        me.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
        order = me.post(f"/occurrences/{occ_id}/checkout", {"match_opt_in": True}).json()
        me.post("/dev/stripe/complete", {"kind": "order", "id": order["order_id"]})
        assert me.post(f"/occurrences/{occ_id}/check-in", {"checkin_code": code}).status_code == 200
        return me

    alice = paid_attendee("alice-paid@newhere.io")
    bob = paid_attendee("bob-paid@newhere.io")

    # Chacun voit l'autre dans la liste des participants (payant → visible).
    alice_sees = alice.get(f"/occurrences/{occ_id}/participants").json()
    bob_sees = bob.get(f"/occurrences/{occ_id}/participants").json()
    assert len(alice_sees) == 1 and len(bob_sees) == 1
    bob_pid, alice_pid = alice_sees[0]["participant_id"], bob_sees[0]["participant_id"]

    # Intents réciproques → match.
    first = alice.post(
        f"/occurrences/{occ_id}/match-intents",
        {"to_participant_id": bob_pid, "relationship_type": "friend"},
    )
    assert first.json()["matched"] is False
    second = bob.post(
        f"/occurrences/{occ_id}/match-intents",
        {"to_participant_id": alice_pid, "relationship_type": "friend"},
    )
    assert second.json()["matched"] is True


def test_story_attendee_toggles_matchability_per_event(client, db, signup, published_occurrence):
    """Un inscrit (gratuit) choisit, par event, d'apparaître ou non dans les rencontres : sans
    opt-in il n'a pas accès à la liste ; il active, puis désactive le matching (ADR-024)."""
    occ = published_occurrence  # event gratuit
    me = signup("toggler@newhere.io")
    sub = me.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    me.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    me.post(f"/occurrences/{occ.id}/register")
    me.post(f"/occurrences/{occ.id}/check-in", {"checkin_code": occ.checkin_code})

    # Pas opté → pas d'accès à la liste des participants.
    assert me.get(f"/occurrences/{occ.id}/participants").status_code == 403

    on = me.post(f"/occurrences/{occ.id}/matchable", {"opt_in": True, "consent": True})
    assert on.status_code == 200 and on.json()["is_matchable"] is True
    assert me.get(f"/occurrences/{occ.id}/participants").status_code == 200  # maintenant visible

    off = me.post(f"/occurrences/{occ.id}/matchable", {"opt_in": False})
    assert off.json()["is_matchable"] is False
    assert me.get(f"/occurrences/{occ.id}/participants").status_code == 403
