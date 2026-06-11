"""User stories — attaching images to events & offers (ADR-032/039)."""

from __future__ import annotations

import pytest

from app.db.seed import seed_categories

pytestmark = pytest.mark.story

_URL = "https://stub.storage.local/cover.png"


def test_story_partner_attaches_and_removes_event_cover(
    db, actor, make_city, make_user, make_partner
):
    """En tant que partenaire, j'attache une image de couverture à mon event ; elle apparaît dans
    le détail et comme `cover_url` dans la liste, et je peux la retirer. Un autre partenaire ne
    peut pas toucher mon event."""
    seed_categories(db)
    city = make_city()
    owner = make_user("owner-img@acme.io", city_id=city.id)
    partner = make_partner(city.id, owner)
    p = actor(owner)
    ev = p.post(
        "/events",
        {
            "title": "Concert avec affiche",
            "city_id": str(city.id),
            "partner_id": str(partner.id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": "2026-09-01T19:00:00+00:00",
            "status": "published",
        },
    ).json()

    attached = p.post(
        "/images",
        {"entity_type": "event", "entity_id": ev["id"], "url": _URL, "is_cover": True},
    )
    assert attached.status_code == 201, attached.text
    img_id = attached.json()["id"]

    detail = p.get(f"/events/{ev['slug']}").json()
    assert any(i["id"] == img_id and i["is_cover"] for i in detail["images"])

    row = next(e for e in p.get("/partner/events").json() if e["id"] == ev["id"])
    assert row["cover_url"] == _URL

    # A foreign partner cannot attach to this event.
    intruder = make_user("intruder-img@beta.io", city_id=city.id)
    make_partner(city.id, intruder)
    refused = actor(intruder).post(
        "/images", {"entity_type": "event", "entity_id": ev["id"], "url": _URL}
    )
    assert refused.status_code == 403

    # Remove it → gone from the detail.
    assert p.delete(f"/images/{img_id}").status_code == 204
    assert p.get(f"/events/{ev['slug']}").json()["images"] == []


def test_story_partner_attaches_offer_image(db, actor, make_city, make_user, make_partner):
    """En tant que partenaire, j'attache une image à mon offre ; un entity_type inconnu → 422."""
    city = make_city()
    owner = make_user("owner-oimg@acme.io", city_id=city.id)
    partner = make_partner(city.id, owner)
    p = actor(owner)
    offer = p.post(
        "/offers",
        {"partner_id": str(partner.id), "title": "Offre illustrée", "status": "published"},
    ).json()

    attached = p.post(
        "/images", {"entity_type": "offer", "entity_id": offer["id"], "url": _URL, "is_cover": True}
    )
    assert attached.status_code == 201, attached.text
    assert p.get(f"/offers/{offer['id']}").json()["images"][0]["url"] == _URL

    bad = p.post("/images", {"entity_type": "banana", "entity_id": offer["id"], "url": _URL})
    assert bad.status_code == 422 and bad.json()["code"] == "invalid_entity_type"
