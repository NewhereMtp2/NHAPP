"""User stories — partner content review before it goes live (ADR-072)."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select

from app.db.seed import seed_categories
from app.models.notification import Notification

pytestmark = pytest.mark.story


def _event_body(city_id, partner_id, title="Concert partenaire"):
    return {
        "title": title,
        "city_id": str(city_id),
        "partner_id": str(partner_id),
        "category_slugs": ["concert"],
        "primary_category_slug": "concert",
        "recurrence_type": "none",
        "start_at": (datetime.now(UTC) + timedelta(days=7)).isoformat(),
        "status": "published",  # a partner "publishing" is really a submit-for-review
    }


def test_story_partner_event_submitted_then_admin_approves(
    db, actor, make_city, make_user, make_partner, grant_role, signup
):
    """Un partenaire soumet un événement : il part « en attente », invisible aux membres, puis un
    admin le valide et il devient visible ; le partenaire est notifié par email (ADR-072)."""
    seed_categories(db)
    city = make_city()
    owner = make_user("mod-owner@acme.io", city_id=city.id)
    partner = make_partner(city.id, owner)
    admin = make_user("mod-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")

    ev = actor(owner).post("/events", _event_body(city.id, partner.id)).json()
    assert ev["status"] == "pending_review"  # never self-published

    # Invisible to a member while pending.
    me = signup("mod-member@newhere.io")
    sub = me.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    me.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    me.patch("/profile", {"city_slug": "montpellier"})
    assert me.get(f"/events/{ev['slug']}").status_code == 404

    # Admin approves → published + visible, and the partner is emailed.
    approved = actor(admin).post(f"/admin/events/{ev['id']}/approve")
    assert approved.status_code == 200 and approved.json()["status"] == "published"
    assert me.get(f"/events/{ev['slug']}").status_code == 200

    mail = (
        db.execute(
            select(Notification).where(
                Notification.type == "partner_content_decision",
                Notification.user_id == owner.id,
            )
        )
        .scalars()
        .all()
    )
    assert len(mail) == 1 and "validé" in mail[0].body


def test_story_admin_rejects_partner_event_with_a_reason(
    db, actor, make_city, make_user, make_partner, grant_role
):
    """Un admin refuse un événement partenaire avec un motif : il passe « refusé », le motif est
    visible du partenaire et lui est envoyé par email ; le partenaire corrige et re-soumet."""
    seed_categories(db)
    city = make_city()
    owner = make_user("rej-owner@acme.io", city_id=city.id)
    partner = make_partner(city.id, owner)
    admin = make_user("rej-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    p = actor(owner)

    ev = p.post("/events", _event_body(city.id, partner.id)).json()
    rejected = actor(admin).post(
        f"/admin/events/{ev['id']}/reject", {"reason": "Photo de mauvaise qualité."}
    )
    assert rejected.status_code == 200
    assert rejected.json()["status"] == "rejected"
    assert rejected.json()["moderation_note"] == "Photo de mauvaise qualité."

    # The partner sees the reason on their own listing.
    row = next(e for e in p.get("/partner/events").json() if e["id"] == ev["id"])
    assert row["status"] == "rejected" and row["moderation_note"] == "Photo de mauvaise qualité."

    mail = (
        db.execute(
            select(Notification).where(
                Notification.type == "partner_content_decision",
                Notification.user_id == owner.id,
            )
        )
        .scalars()
        .all()
    )
    assert len(mail) == 1 and "Photo de mauvaise qualité." in mail[0].body

    # Correcting and resubmitting clears the reason and re-queues it.
    resub = p.patch(f"/events/{ev['id']}", {"title": "Concert corrigé", "status": "published"})
    assert resub.status_code == 200
    assert resub.json()["status"] == "pending_review"
    assert resub.json()["moderation_note"] is None


def test_story_editing_a_published_partner_event_requeues_it(
    db, actor, make_city, make_user, make_partner, grant_role
):
    """Modifier un événement partenaire déjà validé le renvoie en validation (le contenu publié
    n'est pas modifié en douce) ; un admin qui édite ne déclenche pas cela."""
    seed_categories(db)
    city = make_city()
    owner = make_user("edit-owner@acme.io", city_id=city.id)
    partner = make_partner(city.id, owner)
    admin = make_user("edit-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")

    ev = actor(owner).post("/events", _event_body(city.id, partner.id)).json()
    actor(admin).post(f"/admin/events/{ev['id']}/approve")

    # The partner tweaks the title → back to pending_review.
    edited = actor(owner).patch(f"/events/{ev['id']}", {"title": "Nouveau titre"})
    assert edited.json()["status"] == "pending_review"

    # An admin edit of a published event does NOT re-queue it.
    actor(admin).post(f"/admin/events/{ev['id']}/approve")
    admin_edit = actor(admin).patch(f"/events/{ev['id']}", {"title": "Titre admin"})
    assert admin_edit.json()["status"] == "published"


def test_story_admin_rejects_partner_offer_with_a_reason(
    db, actor, make_city, make_user, make_partner, grant_role
):
    """Même circuit pour les offres : refus d'une offre partenaire avec motif (ADR-072)."""
    city = make_city()
    owner = make_user("ro-owner@acme.io", city_id=city.id)
    partner = make_partner(city.id, owner)
    admin = make_user("ro-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    p = actor(owner)

    offer = p.post(
        "/offers",
        {"partner_id": str(partner.id), "title": "Offre douteuse", "status": "published"},
    ).json()
    assert offer["status"] == "pending_review"

    rejected = actor(admin).post(
        f"/admin/offers/{offer['id']}/reject", {"reason": "Réduction non conforme."}
    )
    assert rejected.status_code == 200 and rejected.json()["status"] == "rejected"
    assert rejected.json()["moderation_note"] == "Réduction non conforme."

    # A partner cannot approve their own content.
    denied = p.post(f"/admin/offers/{offer['id']}/approve")
    assert denied.status_code == 403
