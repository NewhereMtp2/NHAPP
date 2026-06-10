"""User stories — partner onboarding & event lifecycle."""

from __future__ import annotations

import pytest

from app.db.seed import seed_categories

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

    # Il crée et publie un event pour son partenaire.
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
    occ_id = detail["occurrences"][0]["id"]

    # Un membre s'inscrit (abonné), puis le partenaire le pointe présent manuellement.
    member = signup("fan@newhere.io")
    sub = member.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    member.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    member.patch("/profile", {"city_slug": "montpellier"})
    reg = member.post(f"/occurrences/{occ_id}/register").json()

    marked = partner.post(
        f"/occurrences/{occ_id}/attendance",
        {"registration_id": reg["id"], "status": "attended"},
    )
    assert marked.status_code == 200
    assert marked.json()["attendance_status"] == "attended"
    assert marked.json()["checkin_method"] == "manual"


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
