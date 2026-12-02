"""User stories — the Beta (ADR-090): free tier, Premium-only member prices, intake questionnaire,
arrival situation, shared contact channels, and Services & produits in Discover.

Anchored on 08-acceptance-tests "Beta (ADR-090)".
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest

from app.db.seed import seed_categories

pytestmark = pytest.mark.story


def _premium(me):
    sub = me.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    me.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})


def _admin(actor, make_user, grant_role, city, email="beta-admin@newhere.io"):
    admin = make_user(email, city_id=city.id)
    grant_role(admin, "super_admin")
    return actor(admin)


def test_story_free_member_uses_the_app_but_pays_the_public_price(
    db, signup, actor, make_city, make_user, grant_role
):
    """En tant que testeur Beta sans abonnement, j'accède à toute l'app (formule Gratuite), je vois
    le prix Premium que je paierais avec la réduction membre, mais je paie le prix public."""
    seed_categories(db)
    city = make_city()
    admin = _admin(actor, make_user, grant_role, city)
    event = admin.post(
        "/events",
        {
            "title": "Dîner des nouveaux arrivants",
            "city_id": str(city.id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": (datetime.now(UTC) + timedelta(days=5)).isoformat(),
            "status": "published",
            "is_free": False,
            "price_cents": 2000,
            "member_discount_pct": 25,
            "currency": "eur",
        },
    ).json()

    me = signup("free-tester@newhere.io")
    assert me.get("/account/subscription").json()["tier"] == "free"

    # No paywall: the catalogue, the detail and Discover all answer.
    cards = me.get("/events").json()
    card = next(c for c in cards if c["slug"] == event["slug"])
    assert card["member_price_cents"] == 1500  # the Premium price, shown as a teaser
    assert me.get(f"/events/{event['slug']}").json()["member_price_cents"] == 1500
    assert me.get("/recommendations/events").status_code == 200

    # …but the checkout charges the public price.
    occ_id = event["occurrences"][0]["id"]
    order = me.post(f"/occurrences/{occ_id}/checkout", {}).json()
    assert order["amount_cents"] == 2000

    # A Premium member gets the member price.
    premium = signup("premium-tester@newhere.io")
    _premium(premium)
    assert premium.get("/account/subscription").json()["tier"] == "premium"
    assert premium.post(f"/occurrences/{occ_id}/checkout", {}).json()["amount_cents"] == 1500


def test_story_free_member_gets_welcome_gifts_but_not_premium_discounts(
    signup, actor, make_city, make_user, grant_role
):
    """En tant que testeur Gratuit, je profite des cadeaux de bienvenue des partenaires, mais une
    offre dont le seul avantage est une réduction est réservée au Premium."""
    city = make_city()
    admin = _admin(actor, make_user, grant_role, city)
    discount = admin.post(
        "/offers",
        {
            "city_id": str(city.id),
            "title": "-15% chez le caviste",
            "discount_pct": 15,
            "status": "published",
        },
    ).json()
    gift = admin.post(
        "/offers",
        {
            "city_id": str(city.id),
            "title": "Café offert",
            "gift_text": "Un café offert",
            "discount_pct": 10,
            "status": "published",
        },
    ).json()

    me = signup("free-offers@newhere.io")
    listed = {o["id"]: o for o in me.get("/offers").json()}
    assert listed[discount["id"]]["requires_premium"] is True
    assert listed[gift["id"]]["requires_premium"] is False

    refused = me.post(f"/offers/{discount['id']}/redeem", {})
    assert refused.status_code == 402
    assert refused.json()["code"] == "premium_required"
    assert me.post(f"/offers/{gift['id']}/redeem", {}).status_code == 200

    premium = signup("premium-offers@newhere.io")
    _premium(premium)
    assert premium.post(f"/offers/{discount['id']}/redeem", {}).status_code == 200


def test_story_tester_fills_the_beta_questionnaire_at_sign_up(
    signup, actor, make_city, make_user, grant_role
):
    """En tant que testeur Beta, je remplis le questionnaire avant de créer mon compte ; mes
    réponses sont enregistrées, ma situation pré-remplit mon profil, l'équipe NewHere les lit, et
    elles disparaissent si je supprime mon compte."""
    city = make_city()
    me = signup("survey@newhere.io")
    answers = {
        "origin_country": "Brésil",
        "arrival_situation": "planning",
        "household": "couple",
        "passions": ["randonnée", "cuisine"],
        "expectations": "Rencontrer du monde rapidement",
    }
    saved = me.put("/account/beta-survey", {"answers": answers})
    assert saved.status_code == 200, saved.text
    assert me.get("/account/beta-survey").json()["answers"]["origin_country"] == "Brésil"
    assert me.get("/profile").json()["arrival_situation"] == "planning"

    rows = _admin(actor, make_user, grant_role, city).get("/admin/beta-surveys").json()
    row = next(r for r in rows if r["email"] == "survey@newhere.io")
    assert row["answers"]["expectations"] == "Rencontrer du monde rapidement"

    assert me.get("/account/export").json()["beta_survey"]["household"] == "couple"
    assert me.post("/account/delete", {"confirm": True}).status_code in (200, 204)
    rows = _admin(actor, make_user, grant_role, city, "beta-admin2@newhere.io").get(
        "/admin/beta-surveys"
    )
    assert all(r["email"] != "survey@newhere.io" for r in rows.json())


def test_story_member_sets_situation_and_picks_contacts_to_share(signup, published_occurrence):
    """En tant que membre, j'indique où j'en suis de mon installation et je choisis quelles
    coordonnées mes connexions verront : seuls ces canaux sont révélés après un match."""
    occ = published_occurrence
    alice = signup("alice-share@newhere.io")
    bob = signup("bob-share@newhere.io")

    profile = alice.patch(
        "/profile",
        {
            "arrival_situation": "arrived",
            "phone": "+33611111111",
            "instagram": "@alice",
            "shared_contact_channels": ["instagram", "email"],
        },
    ).json()
    assert profile["arrival_situation"] == "arrived"
    assert profile["shared_contact_channels"] == ["email", "instagram"]
    assert alice.patch("/profile", {"arrival_situation": "lost"}).status_code == 422
    assert alice.patch("/profile", {"shared_contact_channels": ["fax"]}).status_code == 422

    for me in (alice, bob):
        me.post(f"/occurrences/{occ.id}/register")
        me.post(f"/occurrences/{occ.id}/check-in", {"checkin_code": occ.checkin_code})
        me.post(f"/occurrences/{occ.id}/matchable", {"opt_in": True, "consent": True})
    for me in (alice, bob):
        pid = me.get(f"/occurrences/{occ.id}/participants").json()[0]["participant_id"]
        last = me.post(
            f"/occurrences/{occ.id}/match-intents",
            {"to_participant_id": pid, "relationship_type": "friend"},
        )
    assert last.json()["matched"] is True

    seen = bob.get("/matches").json()[0]["contact"]
    assert seen["instagram"] == "@alice"
    assert seen["email"] == "alice-share@newhere.io"
    assert seen["phone"] is None  # filled in, but not shared


def test_story_discover_matches_services_and_products(
    db, signup, actor, make_city, make_user, grant_role
):
    """En tant que membre, Discover me propose aussi des Services & produits, classés selon mes
    centres d'intérêt (et, sans signal, les offres mises en avant d'abord)."""
    seed_categories(db)
    city = make_city()
    admin = _admin(actor, make_user, grant_role, city)
    yoga = admin.post(
        "/offers",
        {
            "city_id": str(city.id),
            "title": "Cours de yoga",
            "description": "yoga méditation",
            "gift_text": "Premier cours offert",
            "status": "published",
        },
    ).json()
    bank = admin.post(
        "/offers",
        {
            "city_id": str(city.id),
            "title": "Compte bancaire",
            "description": "banque assurance",
            "gift_text": "Frais offerts",
            "status": "published",
            "is_featured": True,
        },
    ).json()

    me = signup("discover-offers@newhere.io")
    cold = me.get("/recommendations/offers").json()["items"]
    assert cold[0]["offer_id"] == bank["id"]  # featured first on cold start

    me.patch("/profile", {"interests": ["yoga", "méditation"]})
    items = me.get("/recommendations/offers").json()["items"]
    assert items[0]["offer_id"] == yoga["id"]
    assert items[0]["summary"]["title"] == "Cours de yoga"
    assert items[0]["reason"]
