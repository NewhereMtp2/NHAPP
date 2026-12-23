"""User stories — partner payouts 7 days after the event (lot D3, ADR-108).

Exercised offline by mocking the Stripe SDK (PAYMENT_MODE=real): a partner's paid sales are held
on its Stripe balance and paid out to its bank by the daily job once the date has been over for
7 days — net of New Here's fee, refunded sales excluded, never twice; a failed payout is retried.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
import stripe

import app.core.config as config
from app.db.seed import seed_categories
from app.models.event import EventOccurrence
from app.models.organization import Partner
from app.models.payment import EventOrder, PartnerPayout
from app.services.stripe_connect import handle_connect_event

pytestmark = pytest.mark.story

INTERNAL = "test-internal-key"


@pytest.fixture
def real_payments(monkeypatch):
    monkeypatch.setenv("PAYMENT_MODE", "real")
    monkeypatch.setenv("STRIPE_SECRET_KEY", "sk_test_x")
    monkeypatch.setenv("INTERNAL_API_KEY", INTERNAL)
    config.get_settings.cache_clear()
    yield
    config.get_settings.cache_clear()


@pytest.fixture
def world(real_payments, db, client, make_city, make_user, grant_role, auth_headers, monkeypatch):
    seed_categories(db)
    city = make_city()
    admin = make_user(f"po-admin-{uuid.uuid4().hex[:6]}@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    ah = auth_headers(admin)
    pid = client.post(
        "/admin/partners", headers=ah, json={"name": "Café Payout", "city_id": str(city.id)}
    ).json()["id"]
    partner = db.get(Partner, uuid.UUID(pid))
    partner.stripe_account_id = f"acct_{uuid.uuid4().hex[:12]}"
    partner.stripe_charges_enabled = True
    partner.stripe_payouts_enabled = True
    db.flush()
    buyer = make_user(f"po-buyer-{uuid.uuid4().hex[:6]}@newhere.io", city_id=city.id)
    monkeypatch.setattr(
        stripe.checkout.Session,
        "create",
        lambda **kw: SimpleNamespace(id="cs_po", url="https://checkout.stripe.com/pay/cs_po"),
    )
    return {"city": city, "ah": ah, "partner": partner, "bh": auth_headers(buyer)}


def _sale(client, db, w, *, days_ago: int) -> EventOrder:
    """A paid sale of the partner for a date that ended `days_ago` days ago."""
    start = datetime.now(UTC) + timedelta(days=3)
    detail = client.post(
        "/events",
        headers=w["ah"],
        json={
            "title": f"Soirée {uuid.uuid4().hex[:4]}",
            "city_id": str(w["city"].id),
            "partner_id": str(w["partner"].id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": start.isoformat(),
            "status": "published",
            "is_free": False,
            "price_cents": 2000,
            "currency": "eur",
        },
    ).json()
    occ_id = detail["occurrences"][0]["id"]
    checkout = client.post(f"/occurrences/{occ_id}/checkout", headers=w["bh"], json={}).json()
    order = db.get(EventOrder, uuid.UUID(checkout["order_id"]))
    order.status = "paid"
    occ = db.get(EventOccurrence, uuid.UUID(occ_id))
    occ.start_at = datetime.now(UTC) - timedelta(days=days_ago, hours=2)
    occ.end_at = datetime.now(UTC) - timedelta(days=days_ago)
    db.flush()
    return order


def _mock_stripe_payouts(monkeypatch, *, available: int = 10**6) -> list[dict]:
    calls: list[dict] = []
    monkeypatch.setattr(
        stripe.Balance,
        "retrieve",
        lambda **kw: {"available": [{"currency": "eur", "amount": available}]},
    )

    def create(**kw):
        calls.append(kw)
        return SimpleNamespace(id=f"po_{len(calls)}")

    monkeypatch.setattr(stripe.Payout, "create", create)
    return calls


def _run(client):
    r = client.post("/internal/payouts/run", headers={"X-Internal-Key": INTERNAL})
    assert r.status_code == 200, r.text
    return r.json()


def test_story_partner_is_paid_out_seven_days_after_the_event(world, client, db, monkeypatch):
    """En tant que partenaire, je reçois sur mon compte bancaire le net de mes ventes (moins la
    part de New Here) 7 jours après la date de l'événement, une seule fois ; les ventes
    remboursées et les dates trop récentes ne sont pas versées."""
    over = _sale(client, db, world, days_ago=8)
    also_over = _sale(client, db, world, days_ago=10)
    too_recent = _sale(client, db, world, days_ago=3)
    refunded = _sale(client, db, world, days_ago=9)
    refunded.status = "refunded"
    db.flush()
    calls = _mock_stripe_payouts(monkeypatch)

    recap = _run(client)
    assert len(recap["paid"]) == 1 and len(calls) == 1
    expected = sum(o.amount_cents - o.application_fee_cents for o in (over, also_over))
    assert calls[0]["amount"] == expected
    assert calls[0]["stripe_account"] == world["partner"].stripe_account_id
    assert calls[0]["idempotency_key"].startswith("newhere-payout-")
    for o in (over, also_over, too_recent, refunded):
        db.refresh(o)
    assert over.payout_id and over.payout_id == also_over.payout_id
    assert too_recent.payout_id is None and refunded.payout_id is None

    # A second run the same day pays nothing more.
    assert _run(client)["paid"] == [] and len(calls) == 1

    # Stripe then reports the payout reached the bank.
    payout = db.get(PartnerPayout, over.payout_id)
    handle_connect_event(
        db,
        {
            "id": "evt_po",
            "type": "payout.paid",
            "data": {"object": {"id": payout.stripe_payout_id}},
        },
    )
    db.refresh(payout)
    assert payout.status == "paid" and payout.amount_cents == expected


def test_story_payout_waits_for_funds_and_retries_after_a_failure(world, client, db, monkeypatch):
    """En tant que New Here, si les fonds du partenaire ne sont pas encore disponibles, le
    versement attend le lendemain ; si la banque le rejette, il est retenté au passage suivant."""
    order = _sale(client, db, world, days_ago=8)
    net = order.amount_cents - order.application_fee_cents

    # Funds not available yet → skipped, nothing linked.
    calls = _mock_stripe_payouts(monkeypatch, available=net - 1)
    recap = _run(client)
    assert recap["paid"] == [] and recap["skipped"][0]["reason"] == "insufficient_available_balance"
    assert calls == []

    # Next day the funds are there → paid out.
    calls = _mock_stripe_payouts(monkeypatch)
    _run(client)
    db.refresh(order)
    first = db.get(PartnerPayout, order.payout_id)

    # The bank rejects it → the sale is unlinked and the next run pays it with a new key.
    handle_connect_event(
        db,
        {
            "id": "evt_po_fail",
            "type": "payout.failed",
            "data": {"object": {"id": first.stripe_payout_id, "failure_code": "account_closed"}},
        },
    )
    db.refresh(order)
    db.refresh(first)
    assert first.status == "failed" and order.payout_id is None
    _run(client)
    assert len(calls) == 2 and calls[1]["idempotency_key"] != calls[0]["idempotency_key"]
    db.refresh(order)
    assert order.payout_id and order.payout_id != first.id


def test_story_partner_lists_its_payouts(world, client, db, monkeypatch, signup):
    """En tant que partenaire, je vois la liste de mes versements et leur statut."""
    pid = str(world["partner"].id)
    token = client.post(f"/admin/partners/{pid}/invite", headers=world["ah"], json={}).json()[
        "token"
    ]
    me = signup(f"po-owner-{uuid.uuid4().hex[:6]}@exemple.fr")
    me.post("/partner/invitations/accept", {"token": token})
    _sale(client, db, world, days_ago=8)
    _mock_stripe_payouts(monkeypatch)
    _run(client)
    payouts = me.get(f"/partner/payments/{pid}/payouts").json()
    assert len(payouts) == 1 and payouts[0]["status"] == "pending"
    assert payouts[0]["order_count"] == 1


def test_story_refund_the_partner_caused_is_deducted_from_its_payout(
    world, client, db, monkeypatch
):
    """En tant que New Here, quand un billet est remboursé par la faute du partenaire, la part de
    New Here qu'il supporte (déjà reprise par Stripe sur son solde) est déduite de son prochain
    versement, une seule fois ; un billet remboursé après avoir été versé est repris en entier."""
    sold = _sale(client, db, world, days_ago=8)
    refunded = _sale(client, db, world, days_ago=8)
    refunded.status, refunded.application_fee_kept = "refunded", True
    db.flush()
    calls = _mock_stripe_payouts(monkeypatch)

    _run(client)
    assert calls[0]["amount"] == _net(sold) - refunded.application_fee_cents
    db.refresh(refunded)
    assert refunded.refund_payout_id is not None and refunded.payout_id is None

    # A sale already paid out, then refunded (New Here gives its fee back): its net comes off
    # the next payout; the deduction is never counted twice.
    sold.status, sold.application_fee_kept = "refunded", False
    # Deductions larger than what is due carry over: nothing is paid, nothing is linked.
    first = _sale(client, db, world, days_ago=8)
    db.flush()
    assert _run(client)["skipped"][0]["reason"] == "nothing_to_pay"
    second = _sale(client, db, world, days_ago=8)
    _run(client)
    assert calls[1]["amount"] == _net(first) + _net(second) - _net(sold)
    assert _run(client)["paid"] == []


def _net(o: EventOrder) -> int:
    return o.amount_cents - o.application_fee_cents
