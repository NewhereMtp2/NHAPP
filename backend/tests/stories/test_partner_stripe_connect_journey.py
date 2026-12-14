"""User stories — partner Stripe Connect onboarding (lot D1, ADR-105)."""

from __future__ import annotations

import uuid

import pytest

from app.core.config import get_settings
from app.db.seed import seed_categories
from app.models.organization import Partner
from app.services.stripe_connect import handle_connect_event

pytestmark = pytest.mark.story


@pytest.fixture
def world(db, signup, actor, make_city, make_user, grant_role):
    seed_categories(db)
    city = make_city()
    admin_user = make_user(f"sc-admin-{uuid.uuid4().hex[:6]}@newhere.io", city_id=city.id)
    grant_role(admin_user, "super_admin")
    admin = actor(admin_user)
    pid = admin.post("/admin/partners", {"name": "Yoga Sud", "city_id": str(city.id)}).json()["id"]
    token = admin.post(f"/admin/partners/{pid}/invite", {}).json()["token"]
    partner = signup(f"yoga-{uuid.uuid4().hex[:6]}@exemple.fr")
    partner.post("/partner/invitations/accept", {"token": token})
    return {"admin": admin, "partner": partner, "pid": pid, "city": city}


def _paid_event(partner, city, pid: str) -> dict:
    return partner.post(
        "/events",
        {
            "title": "Stage de yoga",
            "city_id": str(city.id),
            "partner_id": pid,
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": "2027-09-01T09:00:00+00:00",
            "price_cents": 1500,
            "currency": "eur",
            "status": "published",
        },
    ).json()


def test_story_partner_opens_a_stripe_account_before_selling_paid_events(world, db, monkeypatch):
    """En tant que partenaire, j'ouvre mon compte Stripe depuis mon espace ; tant qu'il ne peut pas
    encaisser, mon événement payant ne peut pas être publié, puis il peut l'être une fois actif."""
    monkeypatch.setattr(get_settings(), "stripe_connect_required", True)
    p, a, pid = world["partner"], world["admin"], world["pid"]

    # Pas encore de compte : statut « none », commission par défaut 10 % (ADR-104).
    status = p.get(f"/partner/payments/{pid}").json()
    assert status["status"] == "none"
    assert status["commission_rate_pct"] == 10.0

    # Un événement payant ne peut pas être validé tant que le compte n'encaisse pas.
    event = _paid_event(p, world["city"], pid)
    assert a.post(f"/admin/events/{event['id']}/approve").status_code == 409

    # Le partenaire lance l'inscription Stripe : lien vers Stripe (en simulé : retour direct).
    link = p.post(f"/partner/payments/{pid}/onboarding").json()["url"]
    assert "/partner/payments?stripe=return" in link
    partner = db.get(Partner, uuid.UUID(pid))
    assert partner.stripe_account_id
    assert p.get(f"/partner/payments/{pid}").json()["status"] == "pending"

    # Stripe signale que le compte peut encaisser (webhook Connect account.updated).
    handle_connect_event(
        db,
        {
            "id": "evt_1",
            "type": "account.updated",
            "data": {
                "object": {
                    "id": partner.stripe_account_id,
                    "charges_enabled": True,
                    "payouts_enabled": True,
                    "details_submitted": True,
                    "requirements": {"disabled_reason": None},
                }
            },
        },
    )
    assert p.get(f"/partner/payments/{pid}").json()["status"] == "active"
    assert a.post(f"/admin/events/{event['id']}/approve").status_code == 200

    # Une deuxième inscription réutilise le même compte.
    p.post(f"/partner/payments/{pid}/onboarding")
    db.refresh(partner)
    assert partner.stripe_account_id == db.get(Partner, uuid.UUID(pid)).stripe_account_id


def test_story_admin_sets_who_bears_the_stripe_fees(world):
    """En tant qu'admin, je règle qui paie les frais Stripe d'un partenaire : 15 % si c'est
    New Here, 10 % sinon, ou un taux propre à ce partenaire."""
    a, p, pid = world["admin"], world["partner"], world["pid"]
    r = a.put(f"/admin/partners/{pid}/payment-terms", {"fees_payer": "newhere"})
    assert r.json()["commission_rate_pct"] == 15.0
    r = a.put(
        f"/admin/partners/{pid}/payment-terms",
        {"fees_payer": "partner", "commission_rate_pct": 8},
    )
    assert r.json()["commission_rate_pct"] == 8.0
    assert a.put(f"/admin/partners/{pid}/payment-terms", {"fees_payer": "x"}).status_code == 422
    # Un partenaire ne peut pas changer ses propres conditions.
    assert (
        p.put(f"/admin/partners/{pid}/payment-terms", {"fees_payer": "newhere"}).status_code == 403
    )


def test_story_partner_refreshes_stripe_status_on_return(world):
    """En tant que partenaire revenant de Stripe, je vois mon statut à jour sans attendre."""
    p, pid = world["partner"], world["pid"]
    p.post(f"/partner/payments/{pid}/onboarding")
    assert p.post(f"/partner/payments/{pid}/refresh").json()["status"] == "active"
