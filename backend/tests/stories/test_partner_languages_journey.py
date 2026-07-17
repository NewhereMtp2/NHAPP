"""User story — a partner declares its spoken languages, shown to members on its events."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest

from app.db.seed import seed_categories

pytestmark = pytest.mark.story


def test_story_partner_languages_surface_on_its_events(
    client, db, make_city, make_user, make_partner, grant_role, auth_headers, signup
):
    """En tant que partenaire, je renseigne les langues que je parle dans mon profil ; elles
    apparaissent sur la fiche de mes événements côté membre, pour que les utilisateurs sachent
    s'ils seront compris."""
    seed_categories(db)
    city = make_city()
    owner = make_user("langs-owner@acme.io", city_id=city.id)
    partner = make_partner(city.id, owner)
    head = auth_headers(owner)

    # Je déclare parler français et espagnol.
    updated = client.patch(
        f"/partner/profile/{partner.id}",
        headers=head,
        json={"languages": ["fr", "es"]},
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["languages"] == ["fr", "es"]

    # Je crée un événement publié.
    ev = client.post(
        "/events",
        headers=head,
        json={
            "title": "Atelier bilingue",
            "city_id": str(city.id),
            "partner_id": str(partner.id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": (datetime.now(UTC) + timedelta(days=7)).isoformat(),
            "status": "published",
        },
    ).json()

    # Partner content goes through review (ADR-072) → an admin approves it before members see it.
    admin = make_user("langs-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    client.post(f"/admin/events/{ev['id']}/approve", headers=auth_headers(admin))

    # Côté membre, la fiche event expose les langues du partenaire via le bloc publisher.
    me = signup("langs-member@newhere.io")
    sub = me.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    me.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    me.patch("/profile", {"city_slug": "montpellier"})

    detail = me.get(f"/events/{ev['slug']}").json()
    assert detail["publisher"]["languages"] == ["fr", "es"]

    # Un événement NewHere (sans partenaire) n'a pas de langues de publisher.
    nh = client.post(
        "/events",
        headers=auth_headers(admin),
        json={
            "title": "Événement NewHere",
            "city_id": str(city.id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": (datetime.now(UTC) + timedelta(days=8)).isoformat(),
            "status": "published",
        },
    ).json()
    nh_detail = me.get(f"/events/{nh['slug']}").json()
    assert nh_detail["publisher"]["is_first_party"] is True
    assert nh_detail["publisher"]["languages"] == []
