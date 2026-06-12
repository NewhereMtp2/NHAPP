"""User stories — real Stripe checkout + webhook (ADR-008), exercised offline by mocking the SDK.

In PAYMENT_MODE=real the dev simulator (/dev/stripe/complete) is off; Stripe drives state via
the signed /webhooks/stripe endpoint, which reuses the same completion logic as the stub.
"""

from __future__ import annotations

from types import SimpleNamespace

import pytest
import stripe

import app.core.config as config

pytestmark = pytest.mark.story


@pytest.fixture
def real_payments(monkeypatch):
    monkeypatch.setenv("PAYMENT_MODE", "real")
    monkeypatch.setenv("STRIPE_SECRET_KEY", "sk_test_x")
    monkeypatch.setenv("STRIPE_PRICE_MONTHLY", "price_monthly")
    config.get_settings.cache_clear()
    yield
    config.get_settings.cache_clear()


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
