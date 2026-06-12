"""Real StripePaymentProvider — exercised offline by mocking the `stripe` SDK (ADR-008/058)."""

from __future__ import annotations

from types import SimpleNamespace

import pytest
import stripe

import app.core.config as config
from app.providers.payments import (
    CheckoutIntent,
    StripePaymentProvider,
    get_payment_provider,
)


@pytest.fixture
def real_payments(monkeypatch):
    monkeypatch.setenv("PAYMENT_MODE", "real")
    monkeypatch.setenv("STRIPE_SECRET_KEY", "sk_test_x")
    monkeypatch.setenv("STRIPE_TAX_RATE_ID", "txr_123")
    config.get_settings.cache_clear()
    yield
    config.get_settings.cache_clear()


def _mock_session_create(monkeypatch) -> dict:
    captured: dict = {}

    def fake_create(**kwargs):
        captured.update(kwargs)
        return SimpleNamespace(id="cs_real_1", url="https://checkout.stripe.com/pay/cs_real_1")

    monkeypatch.setattr(stripe.checkout.Session, "create", fake_create)
    return captured


def test_real_provider_selected_with_key(real_payments):
    assert isinstance(get_payment_provider(), StripePaymentProvider)


def test_subscription_session_uses_price_and_tax_and_discount(real_payments, monkeypatch):
    captured = _mock_session_create(monkeypatch)
    session = StripePaymentProvider().create_checkout_session(
        CheckoutIntent(
            mode="subscription",
            reference="sub-123",
            success_url="https://app/success",
            cancel_url="https://app/cancel",
            price_id="price_monthly",
            customer_email="m@ex.io",
            stripe_coupon_id="co_abc",
            tax_rate_id="txr_123",
        )
    )
    assert session.session_id == "cs_real_1"
    assert captured["mode"] == "subscription"
    assert captured["client_reference_id"] == "sub-123"
    item = captured["line_items"][0]
    assert item["price"] == "price_monthly"
    assert item["tax_rates"] == ["txr_123"]
    assert captured["discounts"] == [{"coupon": "co_abc"}]
    assert captured["customer_email"] == "m@ex.io"


def test_ticket_session_uses_dynamic_price_data(real_payments, monkeypatch):
    captured = _mock_session_create(monkeypatch)
    StripePaymentProvider().create_checkout_session(
        CheckoutIntent(
            mode="payment",
            reference="order-9",
            success_url="https://app/success",
            cancel_url="https://app/cancel",
            amount_cents=800,
            currency="eur",
            product_name="Gala",
            tax_rate_id="txr_123",
        )
    )
    assert captured["mode"] == "payment"
    item = captured["line_items"][0]
    assert item["price_data"]["unit_amount"] == 800
    assert item["price_data"]["currency"] == "eur"
    assert item["price_data"]["product_data"]["name"] == "Gala"
    assert item["tax_rates"] == ["txr_123"]
    assert "discounts" not in captured  # no promo → no coupon


def test_create_coupon_percent(real_payments, monkeypatch):
    captured: dict = {}

    def fake_coupon(**kwargs):
        captured.update(kwargs)
        return SimpleNamespace(id="co_real_1")

    monkeypatch.setattr(stripe.Coupon, "create", fake_coupon)
    coupon_id = StripePaymentProvider().create_coupon(name="WELCOME10", percent_off=10)
    assert coupon_id == "co_real_1"
    assert captured["percent_off"] == 10
    assert captured["duration"] == "once"
