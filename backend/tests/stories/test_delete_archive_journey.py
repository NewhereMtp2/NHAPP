"""User stories — deleting vs archiving events/offers, with the refund path (ADR-073)."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select

from app.db.seed import seed_categories
from app.models.notification import Notification

pytestmark = pytest.mark.story


def _free_event(client, headers, city_id):
    return client.post(
        "/events",
        headers=headers,
        json={
            "title": "Événement gratuit",
            "city_id": str(city_id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": (datetime.now(UTC) + timedelta(days=7)).isoformat(),
            "status": "published",
        },
    ).json()


def _paid_event(client, headers, city_id):
    detail = client.post(
        "/events",
        headers=headers,
        json={
            "title": "Concert payant",
            "city_id": str(city_id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": (datetime.now(UTC) + timedelta(days=7)).isoformat(),
            "status": "published",
            "is_free": False,
            "price_cents": 1500,
            "currency": "eur",
        },
    ).json()
    return detail


def test_story_delete_only_when_untouched_else_archive(
    client, db, make_city, make_user, grant_role, auth_headers, signup
):
    """Un événement sans inscrit peut être supprimé ; dès que quelqu'un s'inscrit, la suppression
    est refusée (il faut archiver) — l'archivage le masque (ADR-073)."""
    seed_categories(db)
    city = make_city()
    admin = make_user("del-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    head = auth_headers(admin)

    # No registration → hard delete works, then it's gone.
    ev = _free_event(client, head, city.id)
    assert client.delete(f"/events/{ev['id']}", headers=head).status_code == 204
    assert client.get(f"/events/{ev['slug']}", headers=head).status_code == 404

    # A second event WITH a registration cannot be deleted.
    ev2 = _free_event(client, head, city.id)
    occ2 = ev2["occurrences"][0]["id"]
    me = signup("del-member@newhere.io")
    sub = me.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    me.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    me.patch("/profile", {"city_slug": "montpellier"})
    assert me.post(f"/occurrences/{occ2}/register").status_code == 200

    refused = client.delete(f"/events/{ev2['id']}", headers=head)
    assert refused.status_code == 409 and refused.json()["code"] == "event_has_participants"

    # Archiving it instead hides it from members and keeps it in the DB.
    archived = client.post(f"/events/{ev2['id']}/archive", headers=head)
    assert archived.status_code == 200 and archived.json()["status"] == "archived"
    assert me.get(f"/events/{ev2['slug']}").status_code == 404


def test_story_archiving_a_paid_event_refunds_and_lists_who_to_refund(
    client, db, make_city, make_user, grant_role, auth_headers, signup
):
    """Archiver un événement payant marque les commandes « remboursé », prévient les inscrits, et
    NewHere peut consulter qui rembourser avec les références Stripe (ADR-073)."""
    seed_categories(db)
    city = make_city()
    admin = make_user("arch-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    head = auth_headers(admin)
    ev = _paid_event(client, head, city.id)
    occ = ev["occurrences"][0]["id"]

    me = signup("arch-buyer@newhere.io")
    sub = me.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    me.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    me.patch("/profile", {"city_slug": "montpellier"})
    order = me.post(f"/occurrences/{occ}/checkout", {}).json()
    me.post("/dev/stripe/complete", {"kind": "order", "id": order["order_id"]})

    # Archive → the order becomes a refund, the buyer is emailed the cancellation notice.
    archived = client.post(f"/events/{ev['id']}/archive", headers=head)
    assert archived.status_code == 200 and archived.json()["status"] == "archived"

    cancels = (
        db.execute(select(Notification).where(Notification.type == "occurrence_cancelled"))
        .scalars()
        .all()
    )
    assert len(cancels) >= 1

    # NewHere's refund list: the order, now refunded, with its Stripe references.
    orders = client.get(f"/admin/events/{ev['id']}/orders", headers=head).json()
    assert len(orders) == 1
    assert orders[0]["status"] == "refunded"
    assert orders[0]["amount_cents"] == 1500
    assert "stripe_payment_intent_id" in orders[0]  # reference field present (null in stub mode)


def test_story_partner_archiving_a_paid_event_alerts_newhere(
    client, db, make_city, make_user, make_partner, grant_role, auth_headers, signup
):
    """Quand un partenaire archive un événement payant avec des inscrits payants, NewHere reçoit
    un email l'invitant à traiter les remboursements (ADR-073)."""
    seed_categories(db)
    city = make_city()
    owner = make_user("pa-owner@acme.io", city_id=city.id)
    partner = make_partner(city.id, owner)
    admin = make_user("pa-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")

    # Partner creates a paid event, admin approves it.
    ev = client.post(
        "/events",
        headers=auth_headers(owner),
        json={
            "title": "Gig partenaire payant",
            "city_id": str(city.id),
            "partner_id": str(partner.id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": (datetime.now(UTC) + timedelta(days=7)).isoformat(),
            "status": "published",
            "is_free": False,
            "price_cents": 2000,
            "currency": "eur",
        },
    ).json()
    client.post(f"/admin/events/{ev['id']}/approve", headers=auth_headers(admin))
    occ = ev["occurrences"][0]["id"]

    me = signup("pa-buyer@newhere.io")
    sub = me.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    me.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    me.patch("/profile", {"city_slug": "montpellier"})
    order = me.post(f"/occurrences/{occ}/checkout", {}).json()
    me.post("/dev/stripe/complete", {"kind": "order", "id": order["order_id"]})

    # The partner archives it → NewHere admins are alerted.
    client.post(f"/events/{ev['id']}/archive", headers=auth_headers(owner))
    alerts = (
        db.execute(
            select(Notification).where(
                Notification.type == "newhere_refunds_needed",
                Notification.user_id == admin.id,
            )
        )
        .scalars()
        .all()
    )
    assert len(alerts) == 1 and "Gig partenaire payant" in alerts[0].body


def test_story_delete_offer_only_when_never_used(
    actor, make_city, make_user, make_partner, grant_role
):
    """Une offre jamais utilisée peut être supprimée ; une offre déjà utilisée ne peut pas l'être
    (il faut l'archiver) — ADR-073."""
    city = make_city()
    owner = make_user("do-owner@acme.io", city_id=city.id)
    partner = make_partner(city.id, owner)
    admin = make_user("do-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    p = actor(owner)

    # Unused offer → deletable.
    draft = p.post("/offers", {"partner_id": str(partner.id), "title": "À supprimer"}).json()
    assert p.delete(f"/offers/{draft['id']}").status_code == 204

    # A used offer cannot be deleted.
    submitted = p.post(
        "/offers",
        {"partner_id": str(partner.id), "title": "Déjà utilisée", "status": "published"},
    ).json()
    actor(admin).post(f"/admin/offers/{submitted['id']}/approve")
    member = actor(make_user("do-member@newhere.io", city_id=city.id))
    assert member.post(f"/offers/{submitted['id']}/redeem").status_code == 200

    refused = p.delete(f"/offers/{submitted['id']}")
    assert refused.status_code == 409 and refused.json()["code"] == "offer_has_redemptions"


def test_story_partner_duplicates_an_event_and_a_service(
    db, actor, make_city, make_user, make_partner
):
    """En tant que partenaire, je duplique un événement et un Service & Produit : le contenu est
    repris (catégories, dates, photos), la copie est un brouillon et l'original est intact
    (ADR-086)."""
    from app.db.seed import seed_categories

    seed_categories(db)
    city = make_city()
    owner = make_user("dup-owner@acme.io", city_id=city.id)
    partner = make_partner(city.id, owner)
    p = actor(owner)

    ev = p.post(
        "/events",
        {
            "title": "Soirée mensuelle",
            "partner_id": str(partner.id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": "2026-11-05T19:00:00+00:00",
            "is_free": False,
            "price_cents": 1500,
            "currency": "eur",
        },
    ).json()

    copy = p.post(f"/events/{ev['id']}/duplicate", {"title": "Soirée mensuelle (copie)"})
    assert copy.status_code == 201, copy.text
    body = copy.json()
    assert body["id"] != ev["id"]
    assert body["slug"] != ev["slug"]  # les liens déjà partagés pointent toujours vers l'original
    assert body["status"] == "draft"  # une copie ne part jamais en ligne toute seule
    assert body["price_cents"] == 1500
    assert [c["slug"] for c in body["categories"]] == ["concert"]
    assert len(body["occurrences"]) == 1
    # Le code de pointage n'est pas partagé : deux événements, deux check-ins.
    assert p.get(f"/events/{ev['slug']}").json()["status"] == "draft"

    offer = p.post(
        "/offers",
        {
            "partner_id": str(partner.id),
            "title": "Formule brunch",
            "offer_type": "local_promotion",
            "discount_pct": 15,
        },
    ).json()
    p.patch(f"/offers/{offer['id']}", {"status": "published"})

    offer_copy = p.post(f"/offers/{offer['id']}/duplicate")
    assert offer_copy.status_code == 201, offer_copy.text
    assert offer_copy.json()["status"] == "draft"  # pas d'héritage du passage en revue
    assert offer_copy.json()["discount_pct"] == 15
    assert p.get(f"/offers/{offer['id']}").json()["status"] == "pending_review"
