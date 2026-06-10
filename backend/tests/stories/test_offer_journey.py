"""User stories — partner offers (M7). Anchored on 08-acceptance-tests "Offers"."""

from __future__ import annotations

import pytest

pytestmark = pytest.mark.story


def test_story_partner_creates_and_publishes_offer(db, actor, make_city, make_user, make_partner):
    """En tant que partenaire, je crée puis publie une offre pour mon établissement ; elle
    apparaît dans la gestion partenaire et est consultable une fois publiée."""
    city = make_city()
    owner = make_user("owner@acme.io", city_id=city.id)
    partner = make_partner(city.id, owner)
    p = actor(owner)

    # Crée l'offre en brouillon.
    created = p.post(
        "/offers",
        {
            "partner_id": str(partner.id),
            "title": "-20% sur le menu du midi",
            "description": "Sur présentation de l'app",
            "offer_type": "local_promotion",
        },
    )
    assert created.status_code == 201, created.text
    offer = created.json()
    assert offer["status"] == "draft"
    assert offer["partner_name"] == partner.name
    assert offer["city_id"] == str(city.id)

    # En brouillon, elle est listée côté partenaire mais reste invisible publiquement.
    assert any(o["id"] == offer["id"] for o in p.get("/partner/offers").json())

    # Publication.
    published = p.patch(f"/offers/{offer['id']}", {"status": "published"})
    assert published.status_code == 200, published.text
    assert published.json()["status"] == "published"

    # Une fois publiée, l'offre est consultable en détail.
    detail = p.get(f"/offers/{offer['id']}")
    assert detail.status_code == 200
    assert detail.json()["status"] == "published"


def test_story_partner_cannot_create_offer_for_another_partner(
    db, actor, make_city, make_user, make_partner, grant_role
):
    """En tant que partenaire, je ne peux pas créer d'offre pour un partenaire dont je ne suis
    pas membre."""
    city = make_city()
    owner = make_user("owner2@acme.io", city_id=city.id)
    make_partner(city.id, owner)  # owner's own partner

    # A second, unrelated partner.
    other_admin = make_user("admin@beta.io", city_id=city.id)
    other_partner = make_partner(city.id, other_admin)

    refused = actor(owner).post(
        "/offers",
        {"partner_id": str(other_partner.id), "title": "Offre pirate"},
    )
    assert refused.status_code == 403
    assert refused.json()["code"] == "forbidden"


def test_story_member_sees_published_offers_only(db, actor, make_city, make_user, make_partner):
    """En tant que membre abonné, je vois les offres publiées de ma ville dans /offers, mais pas
    les brouillons."""
    city = make_city()
    owner = make_user("owner3@acme.io", city_id=city.id)
    partner = make_partner(city.id, owner)
    p = actor(owner)

    published = p.post(
        "/offers",
        {"partner_id": str(partner.id), "title": "Café offert", "status": "published"},
    ).json()
    draft = p.post(
        "/offers",
        {"partner_id": str(partner.id), "title": "Brouillon secret"},
    ).json()

    member = actor(make_user("member@newhere.io", city_id=city.id))
    listed = member.get("/offers")
    assert listed.status_code == 200
    ids = {o["id"] for o in listed.json()}
    assert published["id"] in ids
    assert draft["id"] not in ids

    # The draft detail is hidden from a plain member too.
    assert member.get(f"/offers/{draft['id']}").status_code == 404
