"""User stories — partner ticket sales paid out to the partner's Stripe account (lot D2, ADR-106).

Exercised offline by mocking the Stripe SDK (PAYMENT_MODE=real): a ticket for an onboarded
partner's event is a destination charge — the partner (merchant of record) receives the payment
minus New Here's application fee (commission + estimated Stripe fee); the webhook issues the
ticket; a refund reverses the partner's transfer and returns the fee. First-party events stay on
New Here's account alone.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
import stripe

import app.core.config as config
from app.db.seed import seed_categories
from app.models.event import Event
from app.models.organization import Partner
from app.models.payment import EventOrder
from app.services.refunds import refund_order

pytestmark = pytest.mark.story


@pytest.fixture
def real_payments(monkeypatch):
    monkeypatch.setenv("PAYMENT_MODE", "real")
    monkeypatch.setenv("STRIPE_SECRET_KEY", "sk_test_x")
    monkeypatch.setenv("STRIPE_WEBHOOK_SECRET", "whsec_x")
    monkeypatch.setenv("STRIPE_CONNECT_WEBHOOK_SECRET", "whsec_connect")
    config.get_settings.cache_clear()
    yield
    config.get_settings.cache_clear()


@pytest.fixture
def world(db, client, make_city, make_user, grant_role, auth_headers):
    seed_categories(db)
    city = make_city()
    admin = make_user(f"dc-admin-{uuid.uuid4().hex[:6]}@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    ah = auth_headers(admin)
    pid = client.post(
        "/admin/partners", headers=ah, json={"name": "Café Test", "city_id": str(city.id)}
    ).json()["id"]
    partner = db.get(Partner, uuid.UUID(pid))
    partner.stripe_account_id = f"acct_{uuid.uuid4().hex[:12]}"
    partner.stripe_charges_enabled = True
    db.flush()
    buyer = make_user(f"dc-buyer-{uuid.uuid4().hex[:6]}@newhere.io", city_id=city.id)
    return {"city": city, "ah": ah, "partner": partner, "bh": auth_headers(buyer)}


def _event(client, w, *, partner_id: str | None, vat_rate: str | None = None) -> str:
    detail = client.post(
        "/events",
        headers=w["ah"],
        json={
            "title": "Dégustation",
            "city_id": str(w["city"].id),
            **({"partner_id": partner_id} if partner_id else {}),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": (datetime.now(UTC) + timedelta(days=5)).isoformat(),
            "status": "published",
            "is_free": False,
            "price_cents": 2200,
            "currency": "eur",
        },
    ).json()
    if vat_rate:  # set by the offer wizard in the app; written directly here
        from sqlalchemy.orm import object_session

        ev = object_session(w["partner"]).get(Event, uuid.UUID(detail["id"]))
        ev.vat_rate = vat_rate
        ev.member_discount_pct = None
    return detail["occurrences"][0]["id"]


def _capture_checkout(monkeypatch) -> list[dict]:
    calls: list[dict] = []

    def create(**kw):
        calls.append(kw)
        return SimpleNamespace(id="cs_dc", url="https://checkout.stripe.com/pay/cs_dc")

    monkeypatch.setattr(stripe.checkout.Session, "create", create)
    return calls


def test_story_member_buys_partner_ticket_paid_to_partner_with_commission(
    real_payments, world, client, db, monkeypatch
):
    """En tant que membre, j'achète un billet d'un partenaire : le paiement est reversé au
    partenaire, New Here garde sa commission (10 % du HT) plus les frais Stripe estimés, et mon
    billet est émis ; un remboursement reprend la part du partenaire et rend la commission."""
    partner = world["partner"]
    occ = _event(client, world, partner_id=str(partner.id), vat_rate="10")
    calls = _capture_checkout(monkeypatch)

    checkout = client.post(f"/occurrences/{occ}/checkout", headers=world["bh"], json={}).json()
    order = db.get(EventOrder, uuid.UUID(checkout["order_id"]))

    # Destination charge to the partner; fee = 10 % of HT (VAT 10 %) + the Stripe fee cap
    # (3.25 % + 0.25 €, trued up later, ADR-110) — the partner bears the Stripe fees (ADR-104).
    params = calls[-1]
    assert "stripe_account" not in params
    pi = params["payment_intent_data"]
    assert pi["transfer_data"] == {"destination": partner.stripe_account_id}
    assert pi["on_behalf_of"] == partner.stripe_account_id
    fee = pi["application_fee_amount"]
    amount = order.amount_cents
    ht = round(amount / 1.1 * 0.10) + round(amount * 0.0325) + 25  # cap held (ADR-110)
    assert fee == ht + round(ht * 0.20)  # + 20 % VAT on New Here's fee (ADR-109)
    assert order.stripe_account_id == partner.stripe_account_id
    assert order.application_fee_cents == fee

    # Stripe reports the payment on the platform endpoint → the ticket is issued.
    event = {
        "id": "evt_dc_paid",
        "type": "checkout.session.completed",
        "data": {
            "object": {
                "id": "cs_dc",
                "mode": "payment",
                "client_reference_id": str(order.id),
                "payment_intent": "pi_dc",
            }
        },
    }
    monkeypatch.setattr(stripe.Webhook, "construct_event", lambda payload, sig, secret: event)
    hdr = {"Stripe-Signature": "sig"}
    assert client.post("/webhooks/stripe", content=b"{}", headers=hdr).status_code == 200
    # A replay is harmless.
    assert client.post("/webhooks/stripe", content=b"{}", headers=hdr).status_code == 200
    db.refresh(order)
    assert order.status == "paid" and order.participant_id is not None

    # Refund: the partner's transfer is reversed and New Here's fee returned.
    refunds: list[dict] = []
    monkeypatch.setattr(
        stripe.Refund, "create", lambda **kw: refunds.append(kw) or SimpleNamespace(id="re_dc")
    )
    assert refund_order(db, order)["refunded"] is True
    assert refunds[-1]["reverse_transfer"] is True
    assert refunds[-1]["refund_application_fee"] is True
    assert "stripe_account" not in refunds[-1]


def test_story_no_stripe_fee_surcharge_when_newhere_bears_the_fees(
    real_payments, world, client, db, monkeypatch
):
    """En tant qu'admin, si New Here prend les frais Stripe d'un partenaire, la commission est de
    15 % du HT, sans frais Stripe ajoutés."""
    world["partner"].stripe_fees_payer = "newhere"
    db.flush()
    occ = _event(client, world, partner_id=str(world["partner"].id))
    calls = _capture_checkout(monkeypatch)
    checkout = client.post(f"/occurrences/{occ}/checkout", headers=world["bh"], json={}).json()
    order = db.get(EventOrder, uuid.UUID(checkout["order_id"]))
    fee = calls[-1]["payment_intent_data"]["application_fee_amount"]
    ht = round(order.amount_cents * 0.15)
    assert fee == ht + round(ht * 0.20) == order.application_fee_cents


def test_story_sales_stay_on_newhere_account_when_partner_cannot_take_payments(
    real_payments, world, client, db, monkeypatch
):
    """En tant que New Here, je garde l'encaissement de mes propres événements et de ceux d'un
    partenaire dont le compte Stripe n'est pas encore actif : pas de commission prélevée."""
    calls = _capture_checkout(monkeypatch)

    first_party = _event(client, world, partner_id=None)
    client.post(f"/occurrences/{first_party}/checkout", headers=world["bh"], json={})
    assert "transfer_data" not in calls[-1].get("payment_intent_data", {})

    world["partner"].stripe_charges_enabled = False
    db.flush()
    occ = _event(client, world, partner_id=str(world["partner"].id))
    checkout = client.post(f"/occurrences/{occ}/checkout", headers=world["bh"], json={}).json()
    assert "transfer_data" not in calls[-1].get("payment_intent_data", {})
    order = db.get(EventOrder, uuid.UUID(checkout["order_id"]))
    assert order.stripe_account_id is None and order.application_fee_cents is None


def _paid_partner_order(client, world, db, monkeypatch, *, event_id_out: list | None = None):
    """A paid partner sale (destination charge): returns the order."""
    occ = _event(client, world, partner_id=str(world["partner"].id))
    _capture_checkout(monkeypatch)
    checkout = client.post(f"/occurrences/{occ}/checkout", headers=world["bh"], json={}).json()
    order = db.get(EventOrder, uuid.UUID(checkout["order_id"]))
    order.status = "paid"  # as the webhook does (covered above)
    order.stripe_payment_intent_id = f"pi_{uuid.uuid4().hex[:10]}"
    db.flush()
    return order, occ


def _capture_refunds(monkeypatch) -> list[dict]:
    refunds: list[dict] = []
    monkeypatch.setattr(
        stripe.Refund, "create", lambda **kw: refunds.append(kw) or SimpleNamespace(id="re_x")
    )
    return refunds


def test_story_partner_cancelling_its_event_bears_commission_and_fees(
    real_payments, world, client, db, monkeypatch, signup
):
    """En tant que partenaire, si j'archive mon événement payant, les clients sont remboursés en
    totalité et New Here garde sa commission et ses frais : c'est moi qui les supporte."""
    pid = str(world["partner"].id)
    token = client.post(f"/admin/partners/{pid}/invite", headers=world["ah"], json={}).json()[
        "token"
    ]
    partner_user = signup(f"dc-owner-{uuid.uuid4().hex[:6]}@exemple.fr")
    partner_user.post("/partner/invitations/accept", {"token": token})
    order, occ = _paid_partner_order(client, world, db, monkeypatch)
    refunds = _capture_refunds(monkeypatch)
    from app.models.event import EventOccurrence

    event_id = db.get(EventOccurrence, uuid.UUID(occ)).event_id
    assert partner_user.post(f"/events/{event_id}/archive").status_code == 200
    assert refunds[-1]["reverse_transfer"] is True
    assert refunds[-1]["refund_application_fee"] is False
    db.refresh(order)
    assert order.status == "refunded" and order.application_fee_kept is True


def test_story_newhere_cancelling_gives_its_fee_back(real_payments, world, client, db, monkeypatch):
    """En tant qu'admin New Here, si j'annule une date de moi-même, New Here rend sa commission ;
    si j'agis à la demande du partenaire, New Here la garde."""
    order, occ = _paid_partner_order(client, world, db, monkeypatch)
    refunds = _capture_refunds(monkeypatch)
    assert client.post(f"/occurrences/{occ}/cancel", headers=world["ah"]).status_code == 200
    assert refunds[-1]["refund_application_fee"] is True
    db.refresh(order)
    assert order.application_fee_kept is False

    # Admin "Rembourser" at the partner's request → New Here keeps its fee.
    order2, _ = _paid_partner_order(client, world, db, monkeypatch)
    refunds = _capture_refunds(monkeypatch)
    r = client.post(
        f"/admin/orders/{order2.id}/refund",
        headers=world["ah"],
        json={"reason": "demande du partenaire", "partner_caused": True},
    )
    assert r.status_code == 200
    assert refunds[-1]["refund_application_fee"] is False
    db.refresh(order2)
    assert order2.application_fee_kept is True


def test_story_partner_pays_the_actual_stripe_fee(real_payments, world, client, db, monkeypatch):
    """En tant que partenaire, je paie exactement les frais Stripe réels de chaque vente : New
    Here retient un plafond au paiement, puis me rend la différence dès que Stripe connaît les
    frais (plus la TVA correspondante)."""
    occ = _event(client, world, partner_id=str(world["partner"].id))
    _capture_checkout(monkeypatch)
    checkout = client.post(f"/occurrences/{occ}/checkout", headers=world["bh"], json={}).json()
    order = db.get(EventOrder, uuid.UUID(checkout["order_id"]))
    held_fee, held_total = order.payment_fee_cents, order.application_fee_cents
    actual_fee = 51  # an EEA card: 1.5 % + 0.25 € on 17.60 €

    monkeypatch.setattr(
        stripe.PaymentIntent,
        "retrieve",
        lambda pid, **kw: SimpleNamespace(
            to_dict=lambda: {
                "latest_charge": {
                    "application_fee": "fee_1",
                    "balance_transaction": {
                        "fee_details": [{"type": "stripe_fee", "amount": actual_fee}]
                    },
                }
            }
        ),
    )
    given_back: list[dict] = []
    monkeypatch.setattr(
        stripe.ApplicationFee,
        "create_refund",
        lambda fid, **kw: given_back.append({"id": fid, **kw}),
    )
    event = {
        "id": "evt_fee_settle",
        "type": "checkout.session.completed",
        "data": {
            "object": {
                "id": "cs_dc",
                "mode": "payment",
                "client_reference_id": str(order.id),
                "payment_intent": "pi_fee",
            }
        },
    }
    monkeypatch.setattr(stripe.Webhook, "construct_event", lambda payload, sig, secret: event)
    client.post("/webhooks/stripe", content=b"{}", headers={"Stripe-Signature": "sig"})

    db.refresh(order)
    ht = order.commission_cents + actual_fee
    assert order.payment_fee_cents == actual_fee and order.stripe_fee_cents == actual_fee
    assert order.application_fee_cents == ht + round(ht * 0.20)
    # The partner got back the cap minus the actual fee, with its VAT, once.
    assert given_back == [
        {
            "id": "fee_1",
            "amount": held_total - order.application_fee_cents,
            "idempotency_key": f"newhere-fee-settle-{order.id}",
        }
    ]
    assert held_fee > actual_fee and order.payment_fee_settled_at is not None
    from app.services.payment_fees import settle_pending_fees

    settle_pending_fees(db)
    assert len(given_back) == 1  # never twice
