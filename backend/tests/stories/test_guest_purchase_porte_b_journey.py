"""User stories — porte B: a partner link, a guest purchase, then the account (ADR-093).

Anchored on 08-acceptance-tests "Porte B — guest purchase from a partner (ADR-093)".
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import pytest

from app.core.config import get_settings
from app.db.seed import seed_categories
from app.models.event import Event
from app.models.payment import EventOrder
from app.models.user import User
from app.providers.auth import StubAuthProvider
from tests.conftest import Actor

pytestmark = pytest.mark.story

CONSENT = {"adult_confirmed": True, "terms_accepted": True}


def _identity(client, email: str) -> Actor:
    token = StubAuthProvider(get_settings().jwt_secret).issue_token(uuid.uuid4(), email)
    return Actor(client, {"Authorization": f"Bearer {token}"})


def _partner_event(client, db, make_city, make_user, grant_role, make_partner, auth_headers, **kw):
    """A published paid event belonging to a partner; returns (slug, occurrence id, partner)."""
    seed_categories(db)
    city = make_city()
    admin = make_user("porteb-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    partner = make_partner(city.id, admin)
    detail = client.post(
        "/events",
        headers=auth_headers(admin),
        json={
            "title": "Atelier céramique",
            "city_id": str(city.id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": (datetime.now(UTC) + timedelta(days=10)).isoformat(),
            "status": "published",
            "is_free": False,
            "price_cents": 2500,
            "currency": "eur",
            **kw,
        },
    ).json()
    event = db.get(Event, uuid.UUID(detail["id"]))
    event.partner_id = partner.id
    db.flush()
    return detail["slug"], detail["occurrences"][0]["id"], partner


def test_story_guest_buys_through_a_partner_link_then_activates_in_one_click(
    client, db, make_city, make_user, grant_role, make_partner, auth_headers
):
    """En tant qu'acheteur invité arrivé par le lien d'un partenaire, je paie sans compte (18+ et
    CGV cochées), puis j'active mon espace sans recocher les cases : le billet et le partenaire
    me suivent."""
    slug, occ_id, partner = _partner_event(
        client, db, make_city, make_user, grant_role, make_partner, auth_headers
    )

    # B-1: the page is co-branded and shows the crowd.
    page = client.get(f"/public/events/{slug}").json()
    assert page["partner_name"] == "Acme Events"
    assert page["occurrences"][0]["participant_count"] == 0

    # B-2: no purchase without the 18+ and CGV boxes.
    body = {"name": "Inès", "email": "ines@example.com", "locale": "en", "ref": partner.ref_code}
    refused = client.post(f"/public/occurrences/{occ_id}/checkout", json=body)
    assert refused.status_code == 403
    assert refused.json()["code"] == "adult_confirmation_required"

    checkout = client.post(f"/public/occurrences/{occ_id}/checkout", json={**body, **CONSENT})
    assert checkout.status_code == 200
    order_id = checkout.json()["order_id"]
    order = db.get(EventOrder, uuid.UUID(order_id))
    assert order.ref_partner_id == partner.id and order.locale == "en"
    client.post("/dev/stripe/complete", json={"kind": "order", "id": order_id})

    # B-3: the confirmation, with the email to prefill the activation.
    status = client.get(f"/public/orders/{order_id}").json()
    assert status["status"] == "paid" and status["email"] == "ines@example.com"
    assert status["has_account"] is False

    # B-4: activation — the boxes ticked at purchase count; ticket + partner follow.
    me = _identity(client, "ines@example.com")
    activated = me.post("/auth/sync", {"activation_step": "M4"})
    assert activated.status_code == 200
    assert [r["occurrence_id"] for r in me.get("/me/registrations").json()] == [occ_id]
    user = db.get(User, uuid.UUID(activated.json()["id"]))
    assert user.referral_partner_id == partner.id


def test_story_known_email_purchase_lands_on_the_existing_account(
    client, db, make_city, make_user, grant_role, make_partner, auth_headers, signup
):
    """En tant que membre qui achète depuis la page publique sans être connecté, mon achat est
    rattaché automatiquement à mon compte existant."""
    _slug, occ_id, _partner = _partner_event(
        client, db, make_city, make_user, grant_role, make_partner, auth_headers
    )
    me = signup("known.buyer@example.com")
    order_id = client.post(
        f"/public/occurrences/{occ_id}/checkout",
        json={"name": "Known", "email": "Known.Buyer@example.com", **CONSENT},
    ).json()["order_id"]
    client.post("/dev/stripe/complete", json={"kind": "order", "id": order_id})

    assert client.get(f"/public/orders/{order_id}").json()["has_account"] is True
    assert [r["occurrence_id"] for r in me.get("/me/registrations").json()] == [occ_id]


def test_story_visitor_joins_the_waitlist_of_a_full_event(
    client, db, make_city, make_user, grant_role, make_partner, auth_headers
):
    """En tant que visiteur, quand l'événement est complet, je laisse mon email sur la liste
    d'attente (une seule fois)."""
    _slug, occ_id, _partner = _partner_event(
        client, db, make_city, make_user, grant_role, make_partner, auth_headers, capacity=1
    )
    order_id = client.post(
        f"/public/occurrences/{occ_id}/checkout",
        json={"name": "First", "email": "first@example.com", **CONSENT},
    ).json()["order_id"]
    client.post("/dev/stripe/complete", json={"kind": "order", "id": order_id})
    full = client.post(
        f"/public/occurrences/{occ_id}/checkout",
        json={"name": "Late", "email": "late@example.com", **CONSENT},
    )
    assert full.json()["code"] == "event_sold_out"

    for _ in range(2):
        joined = client.post(
            f"/public/occurrences/{occ_id}/waitlist", json={"email": "Late@example.com"}
        )
        assert joined.status_code == 204
