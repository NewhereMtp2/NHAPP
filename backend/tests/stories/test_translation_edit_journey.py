"""User story — correcting an event translation by hand (ADR-022)."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest

from app.db.seed import seed_categories

pytestmark = pytest.mark.story


def test_story_admin_edits_a_translation_and_it_survives_a_source_edit(
    client, db, make_city, make_user, grant_role, auth_headers, signup
):
    """En tant qu'admin, je corrige la traduction anglaise d'un titre d'événement ; la version
    corrigée est servie aux membres anglophones, et elle n'est pas écrasée quand l'événement (sa
    source française) est ré-édité."""
    seed_categories(db)
    city = make_city()
    admin = make_user("tr-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    head = auth_headers(admin)

    ev = client.post(
        "/events",
        headers=head,
        json={
            "title": "Concert de jazz",
            "description": "Une soirée.",
            "city_id": str(city.id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": (datetime.now(UTC) + timedelta(days=7)).isoformat(),
            "status": "published",
        },
    ).json()
    event_id, slug = ev["id"], ev["slug"]

    # The LLM stub produced an English row already; I override it with a curated title.
    saved = client.put(
        f"/events/{event_id}/translations",
        headers=head,
        json={"locale": "en", "title": "Jazz Night at the Harbour"},
    )
    assert saved.status_code == 200, saved.text
    en_title = next(
        i for i in saved.json()["items"] if i["locale"] == "en" and i["field"] == "title"
    )
    assert en_title["text"] == "Jazz Night at the Harbour"
    assert en_title["source"] == "human"

    # A member reading in English gets my curated title.
    me = signup("tr-member@newhere.io")
    sub = me.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    me.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    me.patch("/profile", {"city_slug": "montpellier", "locale": "en"})
    detail = me.get(f"/events/{slug}?locale=en").json()
    assert detail["title"] == "Jazz Night at the Harbour"

    # Editing the French source re-runs the LLM for the machine locales but must NOT clobber my
    # human English title.
    client.patch(
        f"/events/{event_id}",
        headers=head,
        json={"description": "Une soirée exceptionnelle."},
    )
    after = client.get(f"/events/{event_id}/translations", headers=head).json()
    en_title_after = next(
        i for i in after["items"] if i["locale"] == "en" and i["field"] == "title"
    )
    assert en_title_after["text"] == "Jazz Night at the Harbour"
    assert en_title_after["source"] == "human"


def test_story_partner_cannot_edit_another_partners_translations(
    client, db, make_city, make_user, make_partner, auth_headers
):
    """Un partenaire ne peut pas corriger les traductions de l'événement d'un autre partenaire."""
    seed_categories(db)
    city = make_city()
    owner = make_user("tr-owner@acme.io", city_id=city.id)
    partner = make_partner(city.id, owner)
    ev = client.post(
        "/events",
        headers=auth_headers(owner),
        json={
            "title": "Atelier",
            "city_id": str(city.id),
            "partner_id": str(partner.id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": (datetime.now(UTC) + timedelta(days=7)).isoformat(),
            "status": "published",
        },
    ).json()

    intruder = make_user("tr-intruder@beta.io", city_id=city.id)
    make_partner(city.id, intruder)
    refused = client.put(
        f"/events/{ev['id']}/translations",
        headers=auth_headers(intruder),
        json={"locale": "en", "title": "Hacked"},
    )
    assert refused.status_code == 403
