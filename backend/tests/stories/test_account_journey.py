"""User stories — RGPD self-service (export + suppression de compte, ADR-015/053).

Chaque test est une story (docstring) pilotée via l'API. Ancré sur 08-acceptance-tests.md (RGPD).
"""

from __future__ import annotations

import uuid

import pytest
from sqlalchemy import select

from app.core.problem import ProblemException
from app.models.subscription import Subscription
from app.models.user import User
from app.services.account import anonymize_account

pytestmark = pytest.mark.story


def test_story_member_exports_their_data(signup, published_occurrence):
    """Membre : j'exporte mes données ; le dump contient profil, inscriptions et abonnement."""
    me = signup("export-me@newhere.io")
    sub = me.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    me.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    me.patch("/profile", {"city_slug": "montpellier", "preferred_category_slugs": ["concert"]})

    occ = published_occurrence
    assert me.post(f"/occurrences/{occ.id}/register").status_code == 200

    dump = me.get("/account/export")
    assert dump.status_code == 200
    data = dump.json()
    assert data["account"]["email"] == "export-me@newhere.io"
    assert data["profile"] is not None
    assert "concert" in data["category_preferences"]
    assert any(r["occurrence_id"] == occ.id for r in data["registrations"])
    assert data["subscriptions"] and data["subscriptions"][0]["status"] == "active"


def test_story_member_deletes_account(signup, db):
    """Membre : je supprime mon compte ; je ne peux plus me connecter, mais mon abonnement reste
    conservé sous une identité anonymisée (rétention comptable, ADR-015)."""
    me = signup("delete-me@newhere.io")
    sub = me.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    me.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    user_id = uuid.UUID(me.get("/me").json()["id"])

    gone = me.post("/account/delete")
    assert gone.status_code == 200 and gone.json()["status"] == "anonymized"

    # Le même token ne donne plus accès (la tombstone n'est plus 'active').
    assert me.get("/me").status_code == 401

    # La tombstone est scrubbée mais l'abonnement (comptable) est conservé, lié à elle.
    user = db.get(User, user_id)
    assert user.status == "anonymized"
    assert user.display_name == "Utilisateur supprimé"
    assert user.email != "delete-me@newhere.io"
    kept = db.execute(select(Subscription).where(Subscription.user_id == user_id)).scalars().all()
    assert len(kept) == 1

    # Re-supprimer est rejeté proprement (idempotence côté erreur).
    with pytest.raises(ProblemException):
        anonymize_account(db, user)
