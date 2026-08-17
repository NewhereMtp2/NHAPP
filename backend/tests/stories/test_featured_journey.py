"""User stories — privileged first-party prominence (is_featured, ADR-048)."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest

from app.db.seed import seed_categories

pytestmark = pytest.mark.story


def _event_body(city_id, title, *, featured=False, partner_id=None, in_days=7):
    body = {
        "title": title,
        "city_id": str(city_id),
        "category_slugs": ["concert"],
        "primary_category_slug": "concert",
        "recurrence_type": "none",
        "start_at": (datetime.now(UTC) + timedelta(days=in_days)).isoformat(),
        "status": "published",
        "is_featured": featured,
    }
    if partner_id is not None:
        body["partner_id"] = str(partner_id)
    return body


def test_story_admin_features_event_partner_cannot(
    client, db, make_city, make_user, grant_role, make_partner, auth_headers, signup
):
    """Admin : je mets un événement « à la une » (il remonte en tête du listing membre) ;
    un partenaire qui tente de se mettre en avant est refusé (403)."""
    seed_categories(db)
    city = make_city()
    admin = make_user("feat-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    head = auth_headers(admin)

    # L'événement à la une a lieu PLUS TARD que l'autre : seule la mise en avant peut le hisser
    # en tête, puisque le catalogue est désormais trié par date (ADR-078).
    feat = client.post(
        "/events", headers=head, json=_event_body(city.id, "À la une", featured=True, in_days=30)
    )
    assert feat.status_code == 201 and feat.json()["is_featured"] is True
    client.post("/events", headers=head, json=_event_body(city.id, "Normal récent", in_days=3))

    # Un partenaire ne peut pas s'auto-mettre en avant.
    partner_user = make_user("feat-partner@newhere.io", city_id=city.id)
    partner = make_partner(city.id, partner_user)
    denied = client.post(
        "/events",
        headers=auth_headers(partner_user),
        json=_event_body(city.id, "Promo partenaire", featured=True, partner_id=partner.id),
    )
    assert denied.status_code == 403 and denied.json()["code"] == "forbidden"

    # Côté membre, l'événement à la une est en tête bien qu'il ait lieu le plus tard.
    me = signup("feat-member@newhere.io")
    sub = me.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    me.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    me.patch("/profile", {"city_slug": "montpellier"})

    listing = me.get("/events")
    assert listing.status_code == 200
    titles = [e["title"] for e in listing.json()]
    assert titles[0] == "À la une"


def test_story_member_catalog_is_ordered_by_date_whoever_publishes(
    client, db, make_city, make_user, grant_role, make_partner, auth_headers, signup
):
    """À mise en avant égale, le catalogue membre est trié par date : l'événement partenaire qui
    a lieu le premier passe devant celui de NewHere, quel que soit l'éditeur (ADR-078)."""
    seed_categories(db)
    city = make_city()
    admin = make_user("order-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")

    # NewHere publie d'abord, mais pour dans un mois ; le partenaire publie ensuite, pour demain.
    client.post(
        "/events",
        headers=auth_headers(admin),
        json=_event_body(city.id, "Soirée NewHere", in_days=30),
    )
    partner_user = make_user("order-partner@newhere.io", city_id=city.id)
    partner = make_partner(city.id, partner_user)
    # Partner events go through review (ADR-072) → the admin approves it so it reaches members.
    pev = client.post(
        "/events",
        headers=auth_headers(partner_user),
        json=_event_body(city.id, "Soirée partenaire", partner_id=partner.id, in_days=1),
    ).json()
    client.post(f"/admin/events/{pev['id']}/approve", headers=auth_headers(admin))

    me = signup("order-member@newhere.io")
    sub = me.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    me.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    me.patch("/profile", {"city_slug": "montpellier"})

    titles = [e["title"] for e in me.get("/events").json()]
    assert titles.index("Soirée partenaire") < titles.index("Soirée NewHere")
