"""User stories — real Stripe checkout + webhook (ADR-008), exercised offline by mocking the SDK.

In PAYMENT_MODE=real the dev simulator (/dev/stripe/complete) is off; Stripe drives state via
the signed /webhooks/stripe endpoint, which reuses the same completion logic as the stub.
"""

from __future__ import annotations

from types import SimpleNamespace

import pytest
import stripe

import app.core.config as config

# These tests exercise the ADR-016 paywall itself, which the beta free tier lifts (ADR-090).
pytestmark = [pytest.mark.story, pytest.mark.usefixtures("paywall")]


@pytest.fixture
def real_payments(monkeypatch):
    monkeypatch.setenv("PAYMENT_MODE", "real")
    monkeypatch.setenv("STRIPE_SECRET_KEY", "sk_test_x")
    monkeypatch.setenv("STRIPE_PRICE_MONTHLY", "price_monthly")
    config.get_settings.cache_clear()
    yield
    config.get_settings.cache_clear()


def test_story_ticket_checkout_carries_stripe_metadata(
    real_payments, client, db, make_city, make_user, grant_role, auth_headers, monkeypatch
):
    """Un achat de billet via le vrai Checkout Stripe embarque les metadata (order/event/
    occurrence) pour identifier la vente côté Stripe (event.md)."""
    from datetime import UTC, datetime, timedelta

    from app.db.seed import seed_categories

    seed_categories(db)
    city = make_city()
    admin = make_user("meta-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    detail = client.post(
        "/events",
        headers=auth_headers(admin),
        json={
            "title": "Paid show",
            "city_id": str(city.id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": (datetime.now(UTC) + timedelta(days=5)).isoformat(),
            "status": "published",
            "is_free": False,
            "price_cents": 1500,
            "currency": "eur",
        },
    ).json()
    occ_id = detail["occurrences"][0]["id"]

    captured: dict = {}

    def fake_create(**kw):
        captured.update(kw)
        return SimpleNamespace(id="cs_t", url="https://checkout.stripe.com/pay/cs_t")

    monkeypatch.setattr(stripe.checkout.Session, "create", fake_create)

    buyer = make_user("meta-buyer@newhere.io", city_id=city.id)  # subscribed by default
    resp = client.post(f"/occurrences/{occ_id}/checkout", headers=auth_headers(buyer), json={})
    assert resp.status_code == 200, resp.text
    md = captured["metadata"]
    assert md["newhere_event_id"] == detail["id"]
    assert md["newhere_occurrence_id"] == occ_id
    assert "newhere_order_id" in md
    # The PaymentIntent is stamped too (refunds/disputes carry it).
    assert captured["payment_intent_data"]["metadata"] == md


def test_story_member_subscribes_via_real_stripe_checkout(
    real_payments, client, db, make_city, make_user, auth_headers, monkeypatch
):
    """Membre : je paie l'abonnement via le vrai Checkout Stripe (redirection), Stripe notifie le
    webhook signé, et mon accès se débloque — sans le simulateur dev."""
    make_city()
    user = make_user("real-buyer@newhere.io", subscribed=False)
    h = auth_headers(user)

    # Real Checkout Session creation (SDK mocked) returns a Stripe-hosted URL.
    monkeypatch.setattr(
        stripe.checkout.Session,
        "create",
        lambda **kw: SimpleNamespace(id="cs_1", url="https://checkout.stripe.com/pay/cs_1"),
    )
    checkout = client.post(
        "/billing/create-subscription-checkout", headers=h, json={"plan": "monthly"}
    ).json()
    assert checkout["checkout_url"].startswith("https://checkout.stripe.com/")
    sub_id = checkout["subscription_id"]

    # The dev simulator is disabled in real mode.
    assert (
        client.post("/dev/stripe/complete", json={"kind": "subscription", "id": sub_id}).status_code
        == 404
    )
    assert client.get("/events", headers=h).status_code == 402  # still gated

    # Stripe sends checkout.session.completed → webhook activates the subscription.
    monkeypatch.setattr(
        stripe.Webhook,
        "construct_event",
        lambda payload, sig, secret: {
            "id": "evt_sub",
            "type": "checkout.session.completed",
            "data": {
                "object": {
                    "id": "cs_1",
                    "mode": "subscription",
                    "client_reference_id": sub_id,
                    "customer": "cus_1",
                    "subscription": "sub_stripe_1",
                }
            },
        },
    )
    assert (
        client.post(
            "/webhooks/stripe", content=b"{}", headers={"Stripe-Signature": "sig"}
        ).status_code
        == 200
    )
    assert client.get("/events", headers=h).status_code == 200  # unlocked
