"""User stories — member journey (mirror of 08-acceptance-tests.md).

Each test is one story (docstring) driven entirely through the API. New feature → new story.
"""

from __future__ import annotations

import uuid

import pytest

from app.db.seed import seed_categories

pytestmark = pytest.mark.story


def test_story_member_signs_up_pays_registers_and_checks_in(signup, published_occurrence):
    """Membre : je m'inscris, je paie l'abonnement, je m'inscris à un event, je check-in (QR)."""
    me = signup("alice@newhere.io")

    # Sans abonnement, l'app est verrouillée (ADR-016).
    assert me.get("/events").status_code == 402

    # Je paie (Stripe stub) → webhook simulé → abonnement actif.
    sub = me.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    done = me.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    assert done.status_code == 200 and done.json()["status"] == "active"

    # Je règle ma ville + centres d'intérêt, l'app est déverrouillée.
    me.patch("/profile", {"city_slug": "montpellier", "preferred_category_slugs": ["concert"]})
    assert me.get("/events").status_code == 200

    # Je m'inscris à une occurrence.
    occ = published_occurrence
    reg = me.post(f"/occurrences/{occ.id}/register")
    assert reg.status_code == 200 and reg.json()["status"] == "registered"

    # Je check-in en scannant le QR (code porté par le QR).
    chk = me.post(f"/occurrences/{occ.id}/check-in", {"checkin_code": occ.checkin_code})
    assert chk.status_code == 200
    assert chk.json()["attendance_status"] == "attended"
    assert chk.json()["checkin_method"] == "qr"


def test_story_member_lists_and_cancels_registration(signup, published_occurrence):
    """Membre : je m'inscris, je vois mon inscription dans « Mes inscriptions », puis je l'annule ;
    elle disparaît de la liste."""
    me = signup("dave@newhere.io")
    sub = me.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    me.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    me.patch("/profile", {"city_slug": "montpellier"})

    occ = published_occurrence
    assert me.post(f"/occurrences/{occ.id}/register").status_code == 200

    mine = me.get("/me/registrations")
    assert mine.status_code == 200
    assert any(r["occurrence_id"] == occ.id for r in mine.json())

    cancelled = me.post(f"/occurrences/{occ.id}/cancel-registration")
    assert cancelled.status_code == 200 and cancelled.json()["status"] == "cancelled"

    # Plus aucune inscription active.
    assert all(r["occurrence_id"] != occ.id for r in me.get("/me/registrations").json())

    # Annuler à nouveau renvoie une erreur typée (ADR-045).
    again = me.post(f"/occurrences/{occ.id}/cancel-registration")
    assert again.status_code == 404 and again.json()["code"] == "registration_not_found"


def test_story_member_without_subscription_is_gated(signup, published_occurrence):
    """En tant que membre non abonné : l'app me renvoie 402 et je ne peux pas m'inscrire."""
    me = signup("bob@newhere.io")
    assert me.get("/recommendations/events").status_code == 402
    assert me.post(f"/occurrences/{published_occurrence.id}/register").status_code == 402


def test_story_member_gets_typed_errors(signup, actor, db, make_city, make_user, grant_role):
    """Les erreurs portent un code spécifique (ADR-045) : draft → event_not_published,
    occurrence inexistante → occurrence_not_found."""
    seed_categories(db)
    city = make_city()
    admin = make_user("err-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    detail = (
        actor(admin)
        .post(
            "/events",
            {
                "title": "Brouillon",
                "city_id": str(city.id),
                "category_slugs": ["concert"],
                "primary_category_slug": "concert",
                "recurrence_type": "none",
                "start_at": "2026-09-01T19:00:00+00:00",
                "status": "draft",
            },
        )
        .json()
    )
    draft_occ = detail["occurrences"][0]["id"]

    me = signup("carol@newhere.io")
    sub = me.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    me.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    me.patch("/profile", {"city_slug": "montpellier"})

    draft = me.post(f"/occurrences/{draft_occ}/register")
    assert draft.status_code == 404 and draft.json()["code"] == "event_not_published"

    missing = me.post(f"/occurrences/{uuid.uuid4()}/register")
    assert missing.status_code == 404 and missing.json()["code"] == "occurrence_not_found"
