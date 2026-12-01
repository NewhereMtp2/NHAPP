"""User stories — admin occurrence lifecycle (annulation + remboursements, ADR-031)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import delete, select

from app.core.config import get_settings
from app.db.seed import seed_categories
from app.models.audit import AdminAuditLog
from app.models.event import EventOccurrence
from app.models.payment import EventOrder

pytestmark = pytest.mark.story

_INTERNAL = {"X-Internal-Key": get_settings().internal_api_key}


def test_story_admin_cancels_occurrence_and_logs_refunds(
    client, db, make_city, make_user, grant_role, auth_headers
):
    """Admin : j'annule une date ; l'inscrit payant est remboursé, la liste est journalisée
    dans l'audit, et ré-annuler la même date échoue (409)."""
    seed_categories(db)
    city = make_city()
    admin = make_user("cancel-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    headers = auth_headers(admin)

    detail = client.post(
        "/events",
        headers=headers,
        json={
            "title": "Concert à annuler",
            "city_id": str(city.id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": (datetime.now(UTC) + timedelta(days=7)).isoformat(),
            "status": "published",
            "is_free": False,
            "price_cents": 2000,
        },
    ).json()
    occ_id = detail["occurrences"][0]["id"]

    # Un visiteur anonyme achète un billet payé (iframe public).
    order_id = client.post(
        f"/public/occurrences/{occ_id}/checkout",
        json={
            "adult_confirmed": True,
            "terms_accepted": True,
            "name": "Guest",
            "email": "guest@example.com",
        },
    ).json()["order_id"]
    paid = client.post("/dev/stripe/complete", json={"kind": "order", "id": order_id})
    assert paid.json()["status"] == "paid"

    # Admin annule la date.
    res = client.post(f"/occurrences/{occ_id}/cancel", headers=headers)
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "cancelled"
    assert len(body["refunds"]) == 1 and body["refunds"][0]["amount_cents"] == 2000
    assert body["notified"] >= 1

    # La commande est passée en remboursée, l'occurrence annulée, l'audit journalisé.
    occ = db.get(EventOccurrence, uuid.UUID(occ_id))
    assert occ.status == "cancelled"
    orders = list(
        db.execute(select(EventOrder).where(EventOrder.occurrence_id == occ.id)).scalars()
    )
    assert orders and orders[0].status == "refunded"
    audits = list(
        db.execute(
            select(AdminAuditLog).where(AdminAuditLog.action == "cancel_occurrence")
        ).scalars()
    )
    assert len(audits) == 1
    assert len(audits[0].meta["refunds"]) == 1

    # Ré-annuler est rejeté.
    assert client.post(f"/occurrences/{occ_id}/cancel", headers=headers).status_code == 409


def test_story_internal_extends_recurring_horizon(
    client, db, make_city, make_user, grant_role, auth_headers
):
    """Tâche interne : l'horizon des événements récurrents est étendu — les dates futures
    manquantes sont (re)créées, et un second passage n'en recrée aucune (idempotent)."""
    seed_categories(db)
    city = make_city()
    admin = make_user("horizon-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")

    detail = client.post(
        "/events",
        headers=auth_headers(admin),
        json={
            "title": "Atelier hebdo",
            "city_id": str(city.id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "weekly",
            "start_at": (datetime.now(UTC) + timedelta(days=1)).isoformat(),
            "status": "published",
        },
    ).json()
    event_id = uuid.UUID(detail["id"])

    occs = list(
        db.execute(
            select(EventOccurrence)
            .where(EventOccurrence.event_id == event_id)
            .order_by(EventOccurrence.start_at)
        ).scalars()
    )
    assert len(occs) >= 3  # ~8 semaines d'horizon par défaut

    # Simule un horizon généré plus court : on retire les 2 dernières dates.
    drop_ids = [o.id for o in occs[-2:]]
    db.execute(delete(EventOccurrence).where(EventOccurrence.id.in_(drop_ids)))
    db.flush()

    res = client.post("/internal/occurrences/extend-horizon", headers=_INTERNAL)
    assert res.status_code == 200 and res.json()["created"] == 2

    # Idempotent : un second passage ne recrée rien.
    again = client.post("/internal/occurrences/extend-horizon", headers=_INTERNAL)
    assert again.status_code == 200 and again.json()["created"] == 0
