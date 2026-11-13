"""User stories — member journey (mirror of 08-acceptance-tests.md).

Each test is one story (docstring) driven entirely through the API. New feature → new story.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select

from app.db.seed import seed_categories
from app.models.notification import Notification
from app.models.subscription import Subscription

# These tests exercise the ADR-016 paywall itself, which the beta free tier lifts (ADR-090).
pytestmark = [pytest.mark.story, pytest.mark.usefixtures("paywall")]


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


def test_story_member_cancels_subscription_and_keeps_access_until_period_end(signup, db):
    """Membre : j'annule mon abonnement ; je garde l'accès jusqu'à la fin de la période payée,
    puis l'app se reverrouille (annulation en fin de période, ADR-059)."""
    me = signup("erin@newhere.io")
    sub = me.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    me.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    me.patch("/profile", {"city_slug": "montpellier"})
    assert me.get("/events").status_code == 200

    # Avant annulation : actif, pas de fin programmée.
    status = me.get("/account/subscription").json()
    assert status["status"] == "active"
    assert status["is_active"] is True
    assert status["cancel_at_period_end"] is False

    # J'annule : l'accès reste ouvert jusqu'à current_period_end (pas de remboursement).
    cancelled = me.post("/account/cancel-subscription")
    assert cancelled.status_code == 200
    body = cancelled.json()
    assert body["cancel_at_period_end"] is True
    assert body["is_active"] is True  # toujours dans la période payée
    assert body["status"] == "active"
    assert me.get("/events").status_code == 200  # accès maintenu

    # Annuler à nouveau est idempotent (toujours 200, toujours programmé).
    again = me.post("/account/cancel-subscription")
    assert again.status_code == 200 and again.json()["cancel_at_period_end"] is True

    # La période payée s'achève → plus de renouvellement, l'app se reverrouille (402).
    row = db.get(Subscription, uuid.UUID(sub["subscription_id"]))
    row.current_period_end = datetime.now(UTC) - timedelta(days=1)
    db.flush()
    assert me.get("/account/subscription").json()["is_active"] is False
    assert me.get("/events").status_code == 402


def test_story_member_cancel_without_subscription_is_typed_error(signup):
    """Sans abonnement actif, annuler renvoie une erreur typée (ADR-045)."""
    me = signup("frank@newhere.io")
    resp = me.post("/account/cancel-subscription")
    assert resp.status_code == 409 and resp.json()["code"] == "no_active_subscription"


def test_story_member_without_subscription_is_gated(signup, published_occurrence):
    """En tant que membre non abonné : l'app me renvoie 402 et je ne peux pas m'inscrire."""
    me = signup("bob@newhere.io")
    assert me.get("/recommendations/events").status_code == 402
    assert me.post(f"/occurrences/{published_occurrence.id}/register").status_code == 402


def test_story_member_gets_a_subscription_confirmation_email(signup, db):
    """En tant que membre : quand mon paiement d'abonnement est confirmé, je reçois un email de
    confirmation (une seule fois — les relances webhook ne redéclenchent pas d'envoi)."""
    me = signup("subconfirm@newhere.io")
    sub = me.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    me.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})

    def confirmations():
        return (
            db.execute(select(Notification).where(Notification.type == "subscription_confirmation"))
            .scalars()
            .all()
        )

    assert len(confirmations()) == 1

    # Idempotent: completing again (a Stripe retry) does not re-email.
    me.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    assert len(confirmations()) == 1


def test_story_new_member_gets_a_welcome_email(signup, db):
    """En tant que nouveau membre : mon inscription déclenche un email de bienvenue (une seule fois,
    même si le client resynchronise la session)."""
    me = signup("welcome-me@newhere.io")
    uid = uuid.UUID(me.get("/me").json()["id"])

    def welcomes():
        return (
            db.execute(
                select(Notification).where(
                    Notification.type == "welcome", Notification.user_id == uid
                )
            )
            .scalars()
            .all()
        )

    assert len(welcomes()) == 1

    # A repeat /auth/sync (re-login) must not re-welcome.
    me.post("/auth/sync")
    assert len(welcomes()) == 1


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


def test_story_member_updates_name_and_photo_and_me_reflects_them(signup):
    """Membre : je change mon nom d'affichage et ma photo de profil ; `/me` renvoie les deux, donc
    l'avatar affiché partout suit le nom au lieu de rester figé sur l'e-mail."""
    me = signup("frank@newhere.io")
    sub = me.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    me.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})

    before = me.get("/me").json()
    assert before["avatar_url"] is None

    presign = me.post(
        "/uploads/avatar-presign", {"filename": "moi.png", "content_type": "image/png"}
    )
    assert presign.status_code == 200, presign.text
    avatar_url = presign.json()["object_url"]

    updated = me.patch("/profile", {"display_name": "Frank Zappa", "avatar_url": avatar_url})
    assert updated.status_code == 200, updated.text

    after = me.get("/me").json()
    assert after["display_name"] == "Frank Zappa"
    assert after["avatar_url"] == avatar_url
