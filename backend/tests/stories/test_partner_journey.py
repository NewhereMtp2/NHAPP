"""User stories — partner onboarding & event lifecycle."""

from __future__ import annotations

import uuid

import pytest
from sqlalchemy import select

from app.db.seed import seed_categories
from app.models.notification import Notification

pytestmark = pytest.mark.story


def test_story_admin_invites_partner_who_publishes_and_checks_in(
    db, signup, actor, make_city, make_user, grant_role
):
    """En tant qu'admin j'invite un partenaire ; il accepte via le lien, crée+publie un event,
    puis pointe un inscrit manuellement."""
    seed_categories(db)
    city = make_city()
    admin = make_user("admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    a = actor(admin)

    # Admin crée le partenaire + génère une invitation.
    partner_id = a.post("/admin/partners", {"name": "Acme Events", "city_id": str(city.id)}).json()[
        "id"
    ]
    token = a.post(f"/admin/partners/{partner_id}/invite", {}).json()["token"]

    # Le nouveau partenaire s'inscrit et accepte l'invitation → rôle partenaire.
    partner = signup("owner@acme.io")
    assert partner.post("/partner/invitations/accept", {"token": token}).status_code == 200
    assert any(p["id"] == partner_id for p in partner.get("/partner/context").json())

    # Il crée et soumet un event pour son partenaire ; l'admin le valide (ADR-072).
    detail = partner.post(
        "/events",
        {
            "title": "Concert Acme",
            "city_id": str(city.id),
            "partner_id": partner_id,
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": "2026-09-01T19:00:00+00:00",
            "status": "published",
        },
    ).json()
    assert detail["status"] == "pending_review"
    a.post(f"/admin/events/{detail['id']}/approve")
    occ_id = detail["occurrences"][0]["id"]

    # Un membre s'inscrit (abonné), puis le partenaire le pointe présent manuellement.
    member = signup("fan@newhere.io")
    sub = member.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    member.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    member.patch("/profile", {"city_slug": "montpellier"})
    reg = member.post(f"/occurrences/{occ_id}/register").json()

    marked = partner.post(
        f"/occurrences/{occ_id}/attendance",
        {"participant_id": reg["id"], "status": "attended"},
    )
    assert marked.status_code == 200
    assert marked.json()["attendance_status"] == "attended"
    assert marked.json()["checkin_method"] == "manual"


def test_story_partner_gets_a_welcome_email_on_accept(
    db, signup, actor, make_city, make_user, grant_role
):
    """En tant que nouveau partenaire : accepter l'invitation déclenche un email de bienvenue."""
    city = make_city()
    admin = make_user("welcome-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    a = actor(admin)
    partner_id = a.post("/admin/partners", {"name": "Kebab X", "city_id": str(city.id)}).json()[
        "id"
    ]
    token = a.post(f"/admin/partners/{partner_id}/invite", {}).json()["token"]

    partner = signup("owner@kebabx.io")
    uid = uuid.UUID(partner.get("/me").json()["id"])
    assert partner.post("/partner/invitations/accept", {"token": token}).status_code == 200

    welcomes = (
        db.execute(
            select(Notification).where(
                Notification.type == "partner_welcome", Notification.user_id == uid
            )
        )
        .scalars()
        .all()
    )
    assert len(welcomes) == 1


def test_story_partner_creates_subscription_coupon(
    db, signup, actor, make_city, make_user, grant_role
):
    """En tant que partenaire, je crée un coupon de -20% sur l'abonnement, je le retrouve dans
    ma liste, et un nouvel utilisateur peut l'appliquer à son checkout d'abonnement (partner.md)."""
    seed_categories(db)
    city = make_city()
    admin = make_user("admin3@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    a = actor(admin)
    partner_id = a.post("/admin/partners", {"name": "Acme", "city_id": str(city.id)}).json()["id"]
    token = a.post(f"/admin/partners/{partner_id}/invite", {}).json()["token"]
    partner = signup("owner-promo@acme.io")
    partner.post("/partner/invitations/accept", {"token": token})

    # Partner creates a 20%-off subscription coupon it owns.
    created = partner.post(
        "/partner/promo-codes",
        {"partner_id": partner_id, "code": "ACME20", "discount_value": 20},
    )
    assert created.status_code == 201, created.text
    assert created.json()["kind"] == "account_signup"
    assert created.json()["discount_value"] == 20
    assert created.json()["owner_partner_id"] == partner_id
    assert created.json()["max_uses"] == 1  # subscription coupons are single-use (partner.md)
    assert created.json()["status"] == "active"  # Stripe coupon mirrored (stub)
    assert created.json()["stripe_coupon_id"]

    # It shows up in the partner's own promo list.
    listed = partner.get("/partner/promo-codes").json()
    assert [p["code"] for p in listed] == ["ACME20"]

    # A new user applies it at subscription checkout → redemption recorded.
    buyer = signup("buyer@newhere.io")
    sub = buyer.post(
        "/billing/create-subscription-checkout",
        {"plan": "monthly", "promo_code": "ACME20"},
    )
    assert sub.status_code == 200, sub.text
    from app.models.promo import PromoCode

    promo = db.execute(select(PromoCode).where(PromoCode.code == "ACME20")).scalar_one()
    assert promo.used_count == 1


def test_story_partner_creates_event_coupon_on_paid_event(
    db, signup, actor, make_city, make_user, grant_role
):
    """En tant que partenaire, je crée un coupon (% ou fixe) sur un de mes events PAYANTS, avec
    un nombre de redeems ; impossible sur un event gratuit (partner.md)."""
    seed_categories(db)
    city = make_city()
    admin = make_user("admin-ec@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    a = actor(admin)
    partner_id = a.post("/admin/partners", {"name": "Acme", "city_id": str(city.id)}).json()["id"]
    token = a.post(f"/admin/partners/{partner_id}/invite", {}).json()["token"]
    partner = signup("owner-ec@acme.io")
    partner.post("/partner/invitations/accept", {"token": token})

    paid = partner.post(
        "/events",
        {
            "title": "Paid gig",
            "partner_id": partner_id,
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": "2026-09-01T19:00:00+00:00",
            "status": "published",
            "is_free": False,
            "price_cents": 2000,
            "currency": "eur",
        },
    ).json()
    free = partner.post(
        "/events",
        {
            "title": "Free gig",
            "partner_id": partner_id,
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": "2026-09-02T19:00:00+00:00",
            "status": "published",
            "is_free": True,
        },
    ).json()

    # A fixed-amount coupon (€5) on the paid event, capped at 50 redeems.
    created = partner.post(
        "/partner/promo-codes",
        {
            "partner_id": partner_id,
            "code": "GIG5",
            "kind": "event_payment",
            "discount_type": "amount",
            "discount_value": 500,
            "currency": "eur",
            "event_id": paid["id"],
            "max_uses": 50,
        },
    )
    assert created.status_code == 201, created.text
    assert created.json()["kind"] == "event_payment"
    assert created.json()["event_id"] == paid["id"]
    assert created.json()["discount_type"] == "amount" and created.json()["max_uses"] == 50

    # A coupon on a FREE event is rejected.
    refused = partner.post(
        "/partner/promo-codes",
        {
            "partner_id": partner_id,
            "code": "FREE5",
            "kind": "event_payment",
            "discount_type": "percent",
            "discount_value": 10,
            "event_id": free["id"],
        },
    )
    assert refused.status_code == 422 and refused.json()["code"] == "event_not_free"


def test_story_partner_cannot_create_promo_for_another_partner(
    db, signup, actor, make_city, make_user, grant_role
):
    """En tant que partenaire, je ne peux pas créer un coupon au nom d'un partenaire que je ne
    gère pas (partner.md / ADR-014)."""
    seed_categories(db)
    city = make_city()
    admin = make_user("admin4@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    a = actor(admin)
    mine = a.post("/admin/partners", {"name": "Mine", "city_id": str(city.id)}).json()["id"]
    other = a.post("/admin/partners", {"name": "NotMine", "city_id": str(city.id)}).json()["id"]
    token = a.post(f"/admin/partners/{mine}/invite", {}).json()["token"]
    partner = signup("owner-x@acme.io")
    partner.post("/partner/invitations/accept", {"token": token})

    refused = partner.post(
        "/partner/promo-codes",
        {"partner_id": other, "code": "STEAL20", "discount_value": 20},
    )
    assert refused.status_code == 403


def test_story_member_views_publisher_profiles_and_content(
    db, signup, actor, make_city, make_user, make_partner, grant_role
):
    """En tant que membre, je consulte le profil public d'un partenaire et la marque NewHere, et
    je liste leurs contenus respectifs (badge publisher cliquable, ADR-048)."""
    seed_categories(db)
    city = make_city()
    owner = make_user("pub-owner@acme.io", city_id=city.id)
    partner = make_partner(city.id, owner)
    a = actor(owner)

    # The partner publishes an event; an admin publishes a NewHere first-party event.
    partner_ev = a.post(
        "/events",
        {
            "title": "Concert Acme",
            "partner_id": str(partner.id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": "2026-09-01T19:00:00+00:00",
            "status": "published",
        },
    ).json()
    admin = make_user("pub-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    # The partner event goes through review (ADR-072) → the admin approves it.
    actor(admin).post(f"/admin/events/{partner_ev['id']}/approve")
    actor(admin).post(
        "/events",
        {
            "title": "NewHere Night",
            "city_id": str(city.id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": "2026-09-02T19:00:00+00:00",
            "status": "published",
        },
    )

    member = make_user("pub-viewer@newhere.io", city_id=city.id)
    h = actor(member)

    # The event detail's publisher block carries the partner id (links the badge).
    detail = h.get(f"/events/{partner_ev['slug']}").json()
    assert detail["publisher"]["partner_id"] == str(partner.id)
    assert detail["publisher"]["is_first_party"] is False

    # Public partner profile + the NewHere brand.
    prof = h.get(f"/partners/{partner.id}").json()
    assert prof["name"] == partner.name
    assert "address" in prof and "instagram" in prof
    brand = h.get("/brand").json()
    assert brand["is_first_party"] is True and brand["partner_id"] is None

    # Content scoping: a partner's events vs the NewHere first-party events.
    partner_events = [e["title"] for e in h.get(f"/events?partner_id={partner.id}").json()]
    assert partner_events == ["Concert Acme"]
    np_events = [e["title"] for e in h.get("/events?first_party=true").json()]
    assert np_events == ["NewHere Night"]


def test_story_partner_edits_its_public_profile(
    db, signup, actor, make_city, make_user, grant_role
):
    """En tant que partenaire, je renseigne mon profil (logo, description, adresse, réseaux
    sociaux) ; un partenaire que je ne gère pas m'est interdit (partner.md)."""
    seed_categories(db)
    city = make_city()
    admin = make_user("admin-pp@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    a = actor(admin)
    mine = a.post("/admin/partners", {"name": "Café Riche", "city_id": str(city.id)}).json()["id"]
    other = a.post("/admin/partners", {"name": "Autre", "city_id": str(city.id)}).json()["id"]
    token = a.post(f"/admin/partners/{mine}/invite", {}).json()["token"]
    partner = signup("owner-pp@acme.io")
    partner.post("/partner/invitations/accept", {"token": token})

    updated = partner.patch(
        f"/partner/profile/{mine}",
        {
            "description": "Bar à vins nature",
            "logo_url": "https://cdn.example/logo.png",
            "address": "2 Place de la Comédie, Montpellier",
            "instagram": "@caferiche",
        },
    )
    assert updated.status_code == 200, updated.text
    body = updated.json()
    assert body["description"] == "Bar à vins nature"
    assert body["logo_url"] == "https://cdn.example/logo.png"
    assert body["instagram"] == "@caferiche"

    # GET reflects the saved profile.
    fetched = partner.get(f"/partner/profile/{mine}").json()
    assert fetched["address"] == "2 Place de la Comédie, Montpellier"

    # A partner I don't manage is forbidden.
    assert partner.patch(f"/partner/profile/{other}", {"description": "x"}).status_code == 403


def test_story_partner_cannot_manage_another_partners_event(
    db, signup, actor, make_city, make_user, grant_role, published_occurrence
):
    """En tant que partenaire, je ne peux pas gérer le check-in d'un event qui n'est pas le mien."""
    # published_occurrence belongs to a super_admin-created event (no partner). Make a partner
    # and ensure they're refused on it.
    seed_categories(db)
    other = signup("intruder@acme.io")
    # not a partner yet → 403 (role) ; make them a partner of an unrelated org via invite
    city = make_city("lyon", "Lyon")
    admin = make_user("admin2@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    a = actor(admin)
    pid = a.post("/admin/partners", {"name": "Other", "city_id": str(city.id)}).json()["id"]
    token = a.post(f"/admin/partners/{pid}/invite", {}).json()["token"]
    other.post("/partner/invitations/accept", {"token": token})

    assert other.get(f"/occurrences/{published_occurrence.id}/manage").status_code == 403


def test_story_admin_edits_a_partners_public_page(db, actor, make_city, make_user, grant_role):
    """En tant qu'admin NewHere, je peux corriger la fiche publique d'un partenaire (logo,
    description, liens) sans attendre qu'il se connecte (retour client 2026-07-25).

    L'API l'autorisait déjà (get_managed_partner laisse passer un admin de la ville) ; c'est
    l'écran back-office qui manquait — ce test verrouille l'autorisation côté serveur."""
    city = make_city()
    admin = make_user("fiche-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    a = actor(admin)

    pid = a.post("/admin/partners", {"name": "Café Riche", "city_id": str(city.id)}).json()["id"]

    updated = a.patch(
        f"/partner/profile/{pid}",
        {
            "description": "Torréfacteur depuis 1998.",
            "website_url": "https://cafe-riche.example",
            "languages": ["fr", "en"],
        },
    )
    assert updated.status_code == 200, updated.text
    body = updated.json()
    assert body["description"] == "Torréfacteur depuis 1998."
    assert body["website_url"] == "https://cafe-riche.example"
    assert body["languages"] == ["fr", "en"]

    # And it is what the fiche returns afterwards.
    assert a.get(f"/partner/profile/{pid}").json()["description"] == "Torréfacteur depuis 1998."


def _partner_with_event(a, signup, city, name, email):
    pid = a.post("/admin/partners", {"name": name, "city_id": str(city.id)}).json()["id"]
    token = a.post(f"/admin/partners/{pid}/invite", {}).json()["token"]
    owner = signup(email)
    owner.post("/partner/invitations/accept", {"token": token})
    event = owner.post(
        "/events",
        {
            "title": f"Balade {name}",
            "partner_id": pid,
            "category_slugs": ["walks"],
            "primary_category_slug": "walks",
            "tags": ["  #Coucher de soleil ", "pique-nique", "coucher de soleil"],
            "recurrence_type": "none",
            "start_at": "2027-09-01T19:00:00+00:00",
        },
    ).json()
    return pid, owner, event


def test_story_admin_removes_a_partner_from_the_platform(
    db, signup, actor, make_city, make_user, grant_role
):
    """En tant qu'admin je supprime un partenaire : ses contenus disparaissent, son équipe perd
    l'accès, et il est effacé — ou gardé masqué si des inscriptions y renvoient (ADR-101)."""
    seed_categories(db)
    city = make_city()
    admin = make_user("admin-rm@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    a = actor(admin)

    pid, owner, event = _partner_with_event(a, signup, city, "Rando Club", "owner@rando.io")
    # Organiser keywords (ADR-101): trimmed, lower-cased, '#' dropped, deduplicated.
    assert event["tags"] == ["coucher de soleil", "pique-nique"]
    assert [c["slug"] for c in event["categories"]] == ["walks"]

    # A partner cannot remove itself — admin only.
    assert owner.delete(f"/admin/partners/{pid}").status_code == 403

    assert a.delete(f"/admin/partners/{pid}").json() == {"mode": "deleted"}
    assert owner.get("/partner/context").status_code == 403  # no partner left to manage
    assert all(p["id"] != pid for p in a.get("/admin/partners").json())
    assert a.get(f"/events/{event['slug']}").status_code == 404
    assert a.delete(f"/admin/partners/{pid}").status_code == 404
