"""User stories — admin occurrence lifecycle (annulation + remboursements, ADR-031)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select

from app.db.seed import seed_categories
from app.models.audit import AdminAuditLog
from app.models.event import EventOccurrence
from app.models.payment import EventTicket

pytestmark = pytest.mark.story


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
        json={"name": "Guest", "email": "guest@example.com"},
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

    # Le billet est passé en remboursé, l'occurrence annulée, l'audit journalisé.
    occ = db.get(EventOccurrence, uuid.UUID(occ_id))
    assert occ.status == "cancelled"
    tickets = list(
        db.execute(select(EventTicket).where(EventTicket.occurrence_id == occ.id)).scalars()
    )
    assert tickets and tickets[0].status == "refunded"
    audits = list(
        db.execute(
            select(AdminAuditLog).where(AdminAuditLog.action == "cancel_occurrence")
        ).scalars()
    )
    assert len(audits) == 1
    assert len(audits[0].meta["refunds"]) == 1

    # Ré-annuler est rejeté.
    assert client.post(f"/occurrences/{occ_id}/cancel", headers=headers).status_code == 409
