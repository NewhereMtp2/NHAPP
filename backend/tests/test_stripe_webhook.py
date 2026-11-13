"""Real /webhooks/stripe — mocked SDK. Signature verify, idempotency, reuse of complete_*."""

from __future__ import annotations

import uuid

import pytest
import stripe
from sqlalchemy import select

from app.db.seed import seed_categories
from app.models.payment import EventOrder, PaymentEvent
from app.models.subscription import Subscription, SubscriptionEvent

# These tests exercise the ADR-016 paywall itself, which the beta free tier lifts (ADR-090).
pytestmark = pytest.mark.usefixtures("paywall")


def _event(reference: str, *, mode: str, event_id: str = "evt_1"):
    return {
        "id": event_id,
        "type": "checkout.session.completed",
        "data": {
            "object": {
                "id": "cs_1",
                "mode": mode,
                "client_reference_id": reference,
                "customer": "cus_1",
                "subscription": "sub_stripe_1",
                "payment_intent": "pi_test_123",
            }
        },
    }


class _StripeObjLike:
    """Mimics the real stripe.StripeObject: no `dict.get`, only `.to_dict()` (regression guard)."""

    def __init__(self, data: dict):
        self._data = data

    def to_dict(self) -> dict:
        return dict(self._data)


def _event_obj(reference: str, *, mode: str, event_id: str = "evt_obj"):
    """An event whose data.object is a StripeObject-like (what construct_event really returns)."""
    return {
        "id": event_id,
        "type": "checkout.session.completed",
        "data": {
            "object": _StripeObjLike(
                {
                    "id": "cs_1",
                    "mode": mode,
                    "client_reference_id": reference,
                    "customer": "cus_1",
                    "subscription": "sub_stripe_1",
                }
            )
        },
    }


def _post_webhook(client):
    return client.post("/webhooks/stripe", content=b"{}", headers={"Stripe-Signature": "sig"})


def test_webhook_handles_stripeobject_payload_not_just_dict(
    client, db, make_city, make_user, auth_headers, monkeypatch
):
    """Regression (ADR-058): the real SDK delivers a StripeObject (no dict.get) — handle_event must
    normalize it via .to_dict(), else checkout.session.completed 500s and the sub never wakes up."""
    make_city()
    user = make_user("wh-obj@ex.io", subscribed=False)
    h = auth_headers(user)
    sub_id = client.post(
        "/billing/create-subscription-checkout", headers=h, json={"plan": "monthly"}
    ).json()["subscription_id"]

    monkeypatch.setattr(
        stripe.Webhook,
        "construct_event",
        lambda payload, sig, secret: _event_obj(sub_id, mode="subscription"),
    )
    assert _post_webhook(client).status_code == 200
    assert client.get("/events", headers=h).status_code == 200  # unlocked
    assert db.get(Subscription, uuid.UUID(sub_id)).status == "active"


def test_webhook_activates_subscription_and_is_idempotent(
    client, db, make_city, make_user, auth_headers, monkeypatch
):
    make_city()
    user = make_user("wh@ex.io", subscribed=False)
    h = auth_headers(user)
    sub_id = client.post(
        "/billing/create-subscription-checkout", headers=h, json={"plan": "monthly"}
    ).json()["subscription_id"]
    assert client.get("/events", headers=h).status_code == 402  # still gated

    monkeypatch.setattr(
        stripe.Webhook,
        "construct_event",
        lambda payload, sig, secret: _event(sub_id, mode="subscription"),
    )
    assert _post_webhook(client).status_code == 200
    assert client.get("/events", headers=h).status_code == 200  # unlocked

    sub = db.get(Subscription, uuid.UUID(sub_id))
    assert sub.status == "active"
    assert sub.stripe_customer_id == "cus_1"

    # Replaying the same event id is a no-op (idempotent).
    assert _post_webhook(client).status_code == 200
    rows = list(
        db.execute(
            select(SubscriptionEvent).where(SubscriptionEvent.stripe_event_id == "evt_1")
        ).scalars()
    )
    assert len(rows) == 1


def test_webhook_pays_ticket_order(
    client, db, make_city, make_user, grant_role, auth_headers, monkeypatch
):
    seed_categories(db)
    city = make_city()
    admin = make_user("wh-admin@ex.io", city_id=city.id)
    grant_role(admin, "admin", city_id=city.id)
    detail = client.post(
        "/events",
        headers=auth_headers(admin),
        json={
            "title": "Payant",
            "city_id": str(city.id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": "2030-01-01T19:00:00+00:00",
            "status": "published",
            "is_free": False,
            "price_cents": 1500,
            "currency": "eur",
        },
    ).json()
    occ_id = detail["occurrences"][0]["id"]
    buyer = make_user("buyer@ex.io", city_id=city.id)
    order_id = client.post(
        f"/occurrences/{occ_id}/checkout", headers=auth_headers(buyer), json={}
    ).json()["order_id"]

    monkeypatch.setattr(
        stripe.Webhook,
        "construct_event",
        lambda payload, sig, secret: _event(order_id, mode="payment", event_id="evt_order"),
    )
    assert _post_webhook(client).status_code == 200
    assert db.execute(
        select(PaymentEvent).where(PaymentEvent.stripe_event_id == "evt_order")
    ).scalar_one_or_none()
    # The PaymentIntent id is captured for one-click manual refunds (ADR-073).
    order = db.execute(select(EventOrder).where(EventOrder.id == uuid.UUID(order_id))).scalar_one()
    assert order.stripe_payment_intent_id == "pi_test_123"


def test_webhook_subscription_deleted_ends_subscription(
    client, db, make_city, make_user, auth_headers, monkeypatch
):
    make_city()
    user = make_user("wh-cancel@ex.io", subscribed=False)
    h = auth_headers(user)
    sub_id = client.post(
        "/billing/create-subscription-checkout", headers=h, json={"plan": "monthly"}
    ).json()["subscription_id"]

    # Activate via checkout.session.completed (captures stripe_subscription_id = "sub_stripe_1").
    monkeypatch.setattr(
        stripe.Webhook,
        "construct_event",
        lambda payload, sig, secret: _event(sub_id, mode="subscription"),
    )
    assert _post_webhook(client).status_code == 200
    assert client.get("/events", headers=h).status_code == 200

    # The paid period closes → Stripe fires customer.subscription.deleted (ADR-059).
    deleted = {
        "id": "evt_del",
        "type": "customer.subscription.deleted",
        "data": {"object": {"id": "sub_stripe_1"}},
    }
    monkeypatch.setattr(stripe.Webhook, "construct_event", lambda payload, sig, secret: deleted)
    assert _post_webhook(client).status_code == 200
    sub = db.get(Subscription, uuid.UUID(sub_id))
    assert sub.status == "canceled"
    assert client.get("/events", headers=h).status_code == 402  # access lapsed

    # Idempotent: replaying the deletion event is a no-op (still one event row).
    assert _post_webhook(client).status_code == 200
    rows = list(
        db.execute(
            select(SubscriptionEvent).where(SubscriptionEvent.stripe_event_id == "evt_del")
        ).scalars()
    )
    assert len(rows) == 1


def test_webhook_bad_signature_400(client, monkeypatch):
    def boom(payload, sig, secret):
        raise ValueError("bad sig")

    monkeypatch.setattr(stripe.Webhook, "construct_event", boom)
    resp = _post_webhook(client)
    assert resp.status_code == 400
    assert resp.json()["code"] == "invalid_webhook_signature"
