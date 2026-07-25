"""User stories — offer facial price + affiliate links (client feedback 2026-07-25).

Anchored on 08-acceptance-tests "Offers": an offer carries a facial price so a non-member sees
what membership is worth, and the affiliate-link type belongs to NewHere alone.
"""

from __future__ import annotations

import pytest

pytestmark = pytest.mark.story


def test_story_offer_carries_a_facial_price_and_a_member_discount(
    db, actor, make_city, make_user, grant_role
):
    """Une offre porte un prix public (ce que paie un non-membre) et une réduction abonné·es, pour
    que le prix barré / prix membre soit affichable — y compris hors de l'app.

    Sans prix en base, l'iframe publique n'aurait aucun chiffre à opposer à la réduction."""
    city = make_city()
    admin = make_user("price-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    a = actor(admin)

    created = a.post(
        "/offers",
        {
            "city_id": str(city.id),
            "title": "Massage 60 min",
            "offer_type": "local_promotion",
            "price_cents": 8000,
            "discount_pct": 25,
            "status": "published",
        },
    )
    assert created.status_code == 201, created.text
    offer = created.json()
    assert offer["price_cents"] == 8000
    assert offer["discount_pct"] == 25

    # The summary carries it too — the card renders from the list, not the detail.
    listed = next(o for o in a.get("/offers").json() if o["id"] == offer["id"])
    assert listed["price_cents"] == 8000
    assert listed["discount_pct"] == 25

    # The price can be dropped again explicitly (back to "not priced").
    cleared = a.patch(f"/offers/{offer['id']}", {"clear_price_cents": True})
    assert cleared.status_code == 200
    assert cleared.json()["price_cents"] is None


def test_story_only_newhere_can_publish_an_affiliate_link(
    db, actor, make_city, make_user, make_partner, grant_role
):
    """Un partenaire ne peut pas se déclarer « lien affilié » : le type et l'URL sont réservés à
    NewHere, qui saisit le lien fourni hors application (retour client 2026-07-25).

    Le formulaire partenaire masque le type ; c'est ce refus serveur qui l'empêche vraiment."""
    city = make_city()
    owner = make_user("aff-owner@acme.io", city_id=city.id)
    partner = make_partner(city.id, owner)

    refused = actor(owner).post(
        "/offers",
        {
            "partner_id": str(partner.id),
            "title": "Notre boutique en ligne",
            "offer_type": "affiliate_link",
            "affiliate_url": "https://acme.example/shop?ref=partner",
        },
    )
    assert refused.status_code == 403, refused.text

    # Even on an allowed type, a partner cannot slip a link in.
    refused_url = actor(owner).post(
        "/offers",
        {
            "partner_id": str(partner.id),
            "title": "Notre service",
            "offer_type": "partner_service",
            "affiliate_url": "https://acme.example/shop?ref=partner",
        },
    )
    assert refused_url.status_code == 403, refused_url.text

    # NewHere sets both, and the link comes back for the member UI to make clickable.
    admin = make_user("aff-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    created = actor(admin).post(
        "/offers",
        {
            "partner_id": str(partner.id),
            "title": "La boutique du partenaire",
            "offer_type": "affiliate_link",
            "affiliate_url": "https://acme.example/shop?ref=newhere",
            "status": "published",
        },
    )
    assert created.status_code == 201, created.text
    assert created.json()["affiliate_url"] == "https://acme.example/shop?ref=newhere"


def test_story_an_affiliate_link_needs_the_matching_type(
    db, actor, make_city, make_user, grant_role
):
    """Même pour un admin, une URL affiliée n'a de sens que sur une offre de type « lien
    affilié »."""
    city = make_city()
    admin = make_user("aff-type-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")

    mismatched = actor(admin).post(
        "/offers",
        {
            "city_id": str(city.id),
            "title": "Promo avec un lien qui n'a rien à faire là",
            "offer_type": "local_promotion",
            "affiliate_url": "https://example.test/x",
        },
    )
    assert mismatched.status_code == 422, mismatched.text
    assert mismatched.json()["code"] == "invalid_offer_type"
