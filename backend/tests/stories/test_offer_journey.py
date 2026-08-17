"""User stories — partner offers (M7). Anchored on 08-acceptance-tests "Offers"."""

from __future__ import annotations

import pytest
from sqlalchemy import select

from app.models.notification import Notification

pytestmark = pytest.mark.story


def _approve_offer(actor, make_user, grant_role, city, offer_id):
    """Publish a partner offer the way it now happens: an admin approves the pending review."""
    admin = make_user(f"appr-{offer_id[:8]}@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    resp = actor(admin).post(f"/admin/offers/{offer_id}/approve")
    assert resp.status_code == 200, resp.text
    return resp.json()


def test_story_partner_submits_offer_admin_approves(
    db, actor, make_city, make_user, make_partner, grant_role
):
    """En tant que partenaire, je crée une offre en brouillon puis je la soumets ; elle passe « en
    attente », reste invisible aux membres, et n'est publiée qu'après validation d'un admin
    (ADR-072)."""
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
    assert offer["publisher"]["is_first_party"] is False
    assert offer["publisher"]["name"] == partner.name

    # Je « publie » → en réalité, ça part en validation (le partenaire ne s'auto-publie pas).
    submitted = p.patch(f"/offers/{offer['id']}", {"status": "published"})
    assert submitted.status_code == 200
    assert submitted.json()["status"] == "pending_review"

    # Toujours invisible pour un membre tant que ce n'est pas validé.
    member = actor(make_user("early-member@newhere.io", city_id=city.id))
    assert offer["id"] not in {o["id"] for o in member.get("/offers").json()}

    # Un admin approuve → publiée et consultable.
    approved = _approve_offer(actor, make_user, grant_role, city, offer["id"])
    assert approved["status"] == "published"
    assert offer["id"] in {o["id"] for o in member.get("/offers").json()}


def test_story_admin_creates_newhere_first_party_offer(
    db, actor, make_city, make_user, make_partner, grant_role
):
    """En tant qu'admin, je crée une offre NewHere (sans partenaire, ADR-048) ; un membre la voit
    et l'utilise comme n'importe quelle offre. Un partenaire qui omet le partenaire est refusé."""
    city = make_city()
    admin = make_user("nh-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")

    created = actor(admin).post(
        "/offers",
        {"city_id": str(city.id), "title": "Pass découverte NewHere", "status": "published"},
    )
    assert created.status_code == 201, created.text
    offer = created.json()
    assert offer["partner_id"] is None  # NULL = NewHere
    assert offer["partner_name"] == "NewHere"
    assert offer["city_id"] == str(city.id)
    # The publisher block marks it first-party so the UI can show the NewHere brand (ADR-048).
    assert offer["publisher"]["is_first_party"] is True
    assert offer["publisher"]["name"] == "NewHere"

    # A member sees it and redeems it like any other offer.
    member = actor(make_user("nh-member@newhere.io", city_id=city.id))
    assert any(o["id"] == offer["id"] for o in member.get("/offers").json())
    assert member.post(f"/offers/{offer['id']}/redeem").status_code == 200

    # A partner user omitting partner_id is refused (only NewHere admins own partnerless offers).
    powner = make_user("p-owner@acme.io", city_id=city.id)
    make_partner(city.id, powner)
    refused = actor(powner).post("/offers", {"title": "Sans partenaire", "city_id": str(city.id)})
    assert refused.status_code == 422 and refused.json()["code"] == "partner_required"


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


def test_story_member_sees_published_offers_only(
    db, actor, make_city, make_user, make_partner, grant_role
):
    """En tant que membre abonné, je vois les offres publiées de ma ville dans /offers, mais pas
    les brouillons."""
    city = make_city()
    owner = make_user("owner3@acme.io", city_id=city.id)
    partner = make_partner(city.id, owner)
    p = actor(owner)

    submitted = p.post(
        "/offers",
        {"partner_id": str(partner.id), "title": "Café offert", "status": "published"},
    ).json()
    published = _approve_offer(actor, make_user, grant_role, city, submitted["id"])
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


def test_story_member_redeems_offer_and_rates_it(
    db, actor, make_city, make_user, make_partner, grant_role
):
    """En tant que membre, je marque une offre « utilisée » : chaque clic incrémente mon compteur
    d'usage (promo réutilisable, user.md) ; je peux y attacher une note (ADR-027) ; le détail
    montre mon nombre d'usages et le total."""
    city = make_city()
    owner = make_user("owner4@acme.io", city_id=city.id)
    partner = make_partner(city.id, owner)
    submitted = (
        actor(owner)
        .post(
            "/offers",
            {
                "partner_id": str(partner.id),
                "title": "Dessert offert",
                "status": "published",
                "discount_pct": 20,
                "gift_text": "un café offert",
            },
        )
        .json()
    )
    offer = _approve_offer(actor, make_user, grant_role, city, submitted["id"])

    member = actor(make_user("eater@newhere.io", city_id=city.id))

    first = member.post(f"/offers/{offer['id']}/redeem")
    assert first.status_code == 200, first.text
    assert first.json()["status"] == "redeemed"
    assert first.json()["times_used"] == 1
    assert first.json()["redeemed_at"] is not None

    # Re-using increments the count and lets the member attach a rating (ADR-027).
    again = member.post(f"/offers/{offer['id']}/redeem", {"rating": 5, "comment": "Top !"})
    assert again.status_code == 200
    assert again.json()["times_used"] == 2
    assert again.json()["rating"] == 5

    # The detail shows the member's own use count + the total + the offer benefit fields.
    detail = member.get(f"/offers/{offer['id']}").json()
    assert detail["my_times_used"] == 2
    assert detail["redemption_count"] == 2  # total uses (sum of times_used)
    assert detail["redeemed_by_me"] is True
    assert detail["discount_pct"] == 20 and detail["gift_text"] == "un café offert"


def test_story_member_cannot_redeem_unpublished_offer(
    db, actor, make_city, make_user, make_partner
):
    """En tant que membre, je ne peux pas utiliser une offre non publiée."""
    city = make_city()
    owner = make_user("owner5@acme.io", city_id=city.id)
    partner = make_partner(city.id, owner)
    draft = (
        actor(owner).post("/offers", {"partner_id": str(partner.id), "title": "Pas encore"}).json()
    )

    member = actor(make_user("hungry@newhere.io", city_id=city.id))
    refused = member.post(f"/offers/{draft['id']}/redeem")
    assert refused.status_code == 404
    assert refused.json()["code"] == "offer_not_found"


def test_story_partner_sees_offer_usage_count(
    db, actor, make_city, make_user, make_partner, grant_role
):
    """En tant que partenaire, je vois le nombre d'utilisations de chacune de mes offres."""
    city = make_city()
    owner = make_user("owner6@acme.io", city_id=city.id)
    partner = make_partner(city.id, owner)
    p = actor(owner)
    submitted = p.post(
        "/offers",
        {"partner_id": str(partner.id), "title": "1 boisson offerte", "status": "published"},
    ).json()
    offer = _approve_offer(actor, make_user, grant_role, city, submitted["id"])

    # Two distinct members redeem it.
    for email in ("u1@newhere.io", "u2@newhere.io"):
        actor(make_user(email, city_id=city.id)).post(f"/offers/{offer['id']}/redeem")

    listed = p.get("/partner/offers")
    assert listed.status_code == 200
    row = next(o for o in listed.json() if o["id"] == offer["id"])
    assert row["redemption_count"] == 2


def test_story_admin_broadcasts_offer_localized(
    db, actor, make_city, make_user, make_partner, grant_role
):
    """En tant qu'admin, je diffuse une offre par email à une audience choisie ; chaque
    destinataire reçoit une notification localisée dans sa langue (ADR-026/022)."""
    city = make_city()
    admin = make_user("bcadmin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    a = actor(admin)
    partner = make_partner(city.id, admin)
    offer = a.post(
        "/offers",
        {"partner_id": str(partner.id), "title": "Brunch -30%", "status": "published"},
    ).json()

    fr_user = make_user("fr@newhere.io", city_id=city.id, locale="fr")
    es_user = make_user("es@newhere.io", city_id=city.id, locale="es")

    resp = a.post(
        f"/admin/offers/{offer['id']}/broadcast",
        {
            "channel": "email",
            "email_body": "Profitez-en ce week-end !",
            "audience": {"scope": "manual", "user_ids": [str(fr_user.id), str(es_user.id)]},
        },
    )
    assert resp.status_code == 200, resp.text
    assert resp.json()["recipient_count"] == 2
    assert resp.json()["status"] == "sent"

    # One localized offer_broadcast notification per recipient; the ES body is translated.
    notifs = (
        db.execute(select(Notification).where(Notification.type == "offer_broadcast"))
        .scalars()
        .all()
    )
    by_user = {n.user_id: n for n in notifs}
    assert by_user[fr_user.id].body == "[fr] Profitez-en ce week-end !"
    assert by_user[es_user.id].body == "[es] Profitez-en ce week-end !"


def test_story_admin_broadcast_requires_email_body(
    db, actor, make_city, make_user, make_partner, grant_role
):
    """En tant qu'admin, une diffusion email sans texte est refusée (ADR-026)."""
    city = make_city()
    admin = make_user("bcadmin2@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    a = actor(admin)
    partner = make_partner(city.id, admin)
    offer = a.post(
        "/offers",
        {"partner_id": str(partner.id), "title": "Sans texte", "status": "published"},
    ).json()

    refused = a.post(f"/admin/offers/{offer['id']}/broadcast", {"channel": "email"})
    assert refused.status_code == 422
    assert refused.json()["code"] == "broadcast_body_required"


def test_story_partner_issues_a_coupon_for_their_service(
    db, actor, make_city, make_user, make_partner, grant_role
):
    """En tant que partenaire, je crée un coupon limité pour un de mes Services & Produits ; un
    membre l'utilise en le saisissant à l'échange, et le coupon s'épuise (ADR-085)."""
    city = make_city()
    owner = make_user("coupon-owner@acme.io", city_id=city.id)
    partner = make_partner(city.id, owner)
    p = actor(owner)

    offer = p.post(
        "/offers",
        {
            "partner_id": str(partner.id),
            "title": "Massage découverte",
            "offer_type": "local_promotion",
        },
    ).json()
    p.patch(f"/offers/{offer['id']}", {"status": "published"})
    _approve_offer(actor, make_user, grant_role, city, offer["id"])

    # Le coupon est plafonné à 1 utilisation : c'est ce plafond qui fait tout son intérêt.
    created = p.post(
        "/partner/promo-codes",
        {
            "partner_id": str(partner.id),
            "code": "MASSAGE1",
            "kind": "offer_redemption",
            "discount_type": "percent",
            "discount_value": 30,
            "offer_id": offer["id"],
            "max_uses": 1,
        },
    )
    assert created.status_code == 201, created.text
    assert created.json()["kind"] == "offer_redemption"
    assert created.json()["offer_id"] == offer["id"]
    assert created.json()["status"] == "active"
    # Rien à miroiter côté Stripe : l'avantage est rendu en boutique, pas encaissé par NewHere.
    assert created.json()["stripe_coupon_id"] is None

    member = actor(make_user("coupon-member@newhere.io", city_id=city.id))
    used = member.post(f"/offers/{offer['id']}/redeem", {"promo_code": "MASSAGE1"})
    assert used.status_code == 200, used.text
    assert used.json()["promo_code"] == "MASSAGE1"

    # Épuisé : le membre suivant se voit refuser le code (mais garde l'offre elle-même).
    other = actor(make_user("coupon-member2@newhere.io", city_id=city.id))
    refused = other.post(f"/offers/{offer['id']}/redeem", {"promo_code": "MASSAGE1"})
    assert refused.status_code == 422 and refused.json()["code"] == "promo_exhausted"
    assert other.post(f"/offers/{offer['id']}/redeem").status_code == 200

    # Un code d'un autre Service & Produit ne passe pas non plus.
    second = p.post(
        "/offers",
        {"partner_id": str(partner.id), "title": "Cours de yoga", "offer_type": "local_promotion"},
    ).json()
    p.patch(f"/offers/{second['id']}", {"status": "published"})
    _approve_offer(actor, make_user, grant_role, city, second["id"])
    p.post(
        "/partner/promo-codes",
        {
            "partner_id": str(partner.id),
            "code": "YOGA10",
            "kind": "offer_redemption",
            "discount_value": 10,
            "offer_id": second["id"],
        },
    )
    mismatched = other.post(f"/offers/{offer['id']}/redeem", {"promo_code": "YOGA10"})
    assert mismatched.status_code == 422 and mismatched.json()["code"] == "promo_invalid"
