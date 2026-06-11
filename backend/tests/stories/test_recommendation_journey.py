"""User stories — weekly recommendation digest (ADR-051)."""

from __future__ import annotations

import uuid

import pytest
from sqlalchemy import select

from app.core.config import get_settings
from app.models.notification import Notification

pytestmark = pytest.mark.story


def _member(signup, email: str, *, email_opt_in: bool = True) -> uuid.UUID:
    m = signup(email)
    sub = m.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    m.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    m.patch("/profile", {"city_slug": "montpellier", "preferred_category_slugs": ["concert"]})
    if not email_opt_in:
        m.patch("/notification-preferences", {"email_enabled": False})
    return uuid.UUID(m.get("/me").json()["id"])


def test_story_weekly_recommendation_digest(db, client, signup, published_occurrence):
    """Le digest hebdo (cron interne) envoie à chaque user éligible son top event recommandé ;
    idempotent par récence, et un user opté-out email est sauté (ADR-051).

    `published_occurrence` fournit un event « concert » publié à Montpellier, indexable."""
    key = {"X-Internal-Key": get_settings().internal_api_key}

    # Indexe les events publiés dans le Qdrant (in-memory du test).
    assert client.post("/internal/embeddings/run", headers=key).status_code == 200

    # Deux membres éligibles (intérêt concert + ville) + un troisième opté-out email.
    a_id = _member(signup, "reco-a@newhere.io")
    b_id = _member(signup, "reco-b@newhere.io")
    out_id = _member(signup, "reco-out@newhere.io", email_opt_in=False)

    run = client.post("/internal/recommendations/send", headers=key)
    assert run.status_code == 200, run.text
    assert run.json()["sent"] >= 2

    def has_reco(uid: uuid.UUID) -> bool:
        return (
            db.execute(
                select(Notification.id).where(
                    Notification.type == "event_recommendation", Notification.user_id == uid
                )
            ).first()
            is not None
        )

    assert has_reco(a_id) and has_reco(b_id)  # les opt-in sont notifiés
    assert not has_reco(out_id)  # l'opté-out email est sauté

    # Re-run dans l'intervalle → personne (anti-spam par récence).
    assert client.post("/internal/recommendations/send", headers=key).json()["sent"] == 0
