"""Real StripePaymentProvider — exercised offline by mocking the `stripe` SDK (ADR-008/058)."""

from __future__ import annotations

from types import SimpleNamespace

import pytest
import stripe

import app.core.config as config
from app.providers.payments import (
    CheckoutIntent,
    PriceSpec,
    StripePaymentProvider,
    StubPaymentProvider,
    get_payment_provider,
)

_SPECS = [
    PriceSpec("newhere_sub_monthly", 999, "eur", "month", 1),
    PriceSpec("newhere_sub_semiannual", 4795, "eur", "month", 6),
]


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


def test_stub_ensure_prices_is_deterministic():
    out = StubPaymentProvider().ensure_prices(product_name="Sub", specs=_SPECS)
    assert out == {
        "newhere_sub_monthly": "price_stub_newhere_sub_monthly",
        "newhere_sub_semiannual": "price_stub_newhere_sub_semiannual",
    }
    # Idempotent: same ids on re-run.
    assert StubPaymentProvider().ensure_prices(product_name="Sub", specs=_SPECS) == out


def test_real_ensure_prices_creates_then_reuses(real_payments, monkeypatch):
    created: list[dict] = []
    products: list[dict] = []
    store: dict[str, str] = {}  # lookup_key → price id (simulates Stripe state across runs)

    def fake_price_list(**kwargs):
        key = kwargs["lookup_keys"][0]
        if key in store:
            return SimpleNamespace(data=[SimpleNamespace(id=store[key])])
        return SimpleNamespace(data=[])

    def fake_price_create(**kwargs):
        created.append(kwargs)
        pid = f"price_{kwargs['lookup_key']}"
        store[kwargs["lookup_key"]] = pid
        return SimpleNamespace(id=pid)

    def fake_product_search(**kwargs):
        return SimpleNamespace(data=[])

    def fake_product_create(**kwargs):
        products.append(kwargs)
        return SimpleNamespace(id="prod_1")

    monkeypatch.setattr(stripe.Price, "list", fake_price_list)
    monkeypatch.setattr(stripe.Price, "create", fake_price_create)
    monkeypatch.setattr(stripe.Product, "search", fake_product_search)
    monkeypatch.setattr(stripe.Product, "create", fake_product_create)

    out = StripePaymentProvider().ensure_prices(product_name="Sub", specs=_SPECS)
    assert out == {
        "newhere_sub_monthly": "price_newhere_sub_monthly",
        "newhere_sub_semiannual": "price_newhere_sub_semiannual",
    }
    assert len(created) == 2 and len(products) == 1  # one shared product, two prices
    monthly = next(c for c in created if c["lookup_key"] == "newhere_sub_monthly")
    assert monthly["unit_amount"] == 999
    assert monthly["recurring"] == {"interval": "month", "interval_count": 1}
    semi = next(c for c in created if c["lookup_key"] == "newhere_sub_semiannual")
    assert semi["unit_amount"] == 4795 and semi["recurring"]["interval_count"] == 6

    # Second run: both prices already exist → no new create, ids reused (idempotent).
    out2 = StripePaymentProvider().ensure_prices(product_name="Sub", specs=_SPECS)
    assert out2 == out
    assert len(created) == 2 and len(products) == 1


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
