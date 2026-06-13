"""Payment provider port + stub + real Stripe adapter (ADR-008/025/058).

The seam carries a typed `CheckoutIntent` (everything Stripe Checkout needs). The stub returns a
fake Checkout URL/coupon id and charges nothing; the dev webhook simulator (/dev/stripe/complete)
stands in for Stripe events in stub mode. The real adapter creates hosted Checkout Sessions
(static Price for subscriptions, dynamic `price_data` for tickets), mirrors promo coupons, and
applies VAT via manual Stripe Tax Rates (inclusive/TTC) — never Stripe Tax (ADR-058).

`import stripe` is lazy (inside methods) so stub/tests never need the SDK configured.
"""

from __future__ import annotations

import contextlib
import secrets
from dataclasses import dataclass
from typing import Protocol

from app.core.config import get_settings
from app.core.errors import problem


@dataclass
class CheckoutSession:
    session_id: str
    url: str


@dataclass
class CheckoutIntent:
    mode: str  # 'subscription' | 'payment'
    reference: str  # our subscription/order id → Stripe client_reference_id
    success_url: str
    cancel_url: str
    price_id: str | None = None  # subscription: a static Stripe Price id
    amount_cents: int | None = None  # ticket: dynamic price_data unit_amount
    currency: str | None = None
    product_name: str | None = None
    customer_email: str | None = None
    stripe_coupon_id: str | None = None  # mirrored promo coupon (ADR-025)
    tax_rate_id: str | None = None  # manual VAT TaxRate id (ADR-058)


class PaymentProvider(Protocol):
    def create_checkout_session(self, intent: CheckoutIntent) -> CheckoutSession:
        """Create a Checkout Session for a subscription or a ticket order."""
        ...

    def create_coupon(
        self,
        *,
        name: str,
        percent_off: int | None = None,
        amount_off_cents: int | None = None,
        currency: str | None = None,
        max_redemptions: int | None = None,
    ) -> str:
        """Mirror a NewHere promo as a Stripe coupon; returns the coupon id."""
        ...

    def delete_coupon(self, coupon_id: str) -> None: ...

    def cancel_subscription(
        self, stripe_subscription_id: str, *, at_period_end: bool = True
    ) -> None:
        """Cancel a Stripe subscription; at_period_end keeps access until the paid period ends."""
        ...


class StubPaymentProvider:
    def create_checkout_session(self, intent: CheckoutIntent) -> CheckoutSession:
        session_id = f"cs_stub_{secrets.token_hex(8)}"
        return CheckoutSession(
            session_id=session_id,
            url=f"https://stub.checkout.local/{intent.mode}/{intent.reference}?session={session_id}",
        )

    def create_coupon(
        self,
        *,
        name: str,
        percent_off: int | None = None,
        amount_off_cents: int | None = None,
        currency: str | None = None,
        max_redemptions: int | None = None,
    ) -> str:
        return f"co_stub_{secrets.token_hex(6)}"

    def delete_coupon(self, coupon_id: str) -> None:
        return None

    def cancel_subscription(
        self, stripe_subscription_id: str, *, at_period_end: bool = True
    ) -> None:
        return None


class StripePaymentProvider:
    """Real Stripe Checkout (hosted). VAT via manual Tax Rates (inclusive/TTC), ADR-058."""

    def _stripe(self):  # type: ignore[no-untyped-def]
        import stripe

        stripe.api_key = get_settings().stripe_secret_key
        return stripe

    def create_checkout_session(self, intent: CheckoutIntent) -> CheckoutSession:
        stripe = self._stripe()
        tax_rates = [intent.tax_rate_id] if intent.tax_rate_id else None

        if intent.mode == "subscription":
            line_item: dict = {"price": intent.price_id, "quantity": 1}
        else:
            line_item = {
                "price_data": {
                    "currency": intent.currency or "eur",
                    "unit_amount": intent.amount_cents,
                    "product_data": {"name": intent.product_name or "NewHere"},
                },
                "quantity": 1,
            }
        if tax_rates:
            line_item["tax_rates"] = tax_rates

        params: dict = {
            "mode": intent.mode,
            "line_items": [line_item],
            "client_reference_id": intent.reference,
            "success_url": intent.success_url,
            "cancel_url": intent.cancel_url,
        }
        if intent.customer_email:
            params["customer_email"] = intent.customer_email
        if intent.stripe_coupon_id:
            params["discounts"] = [{"coupon": intent.stripe_coupon_id}]

        try:
            session = stripe.checkout.Session.create(**params)
        except stripe.StripeError as exc:  # pragma: no cover - exercised via mock
            raise problem("payment_provider_error", str(exc)) from exc
        return CheckoutSession(session_id=session.id, url=session.url)

    def create_coupon(
        self,
        *,
        name: str,
        percent_off: int | None = None,
        amount_off_cents: int | None = None,
        currency: str | None = None,
        max_redemptions: int | None = None,
    ) -> str:
        stripe = self._stripe()
        params: dict = {"name": name, "duration": "once"}
        if percent_off is not None:
            params["percent_off"] = percent_off
        else:
            params["amount_off"] = amount_off_cents
            params["currency"] = currency or "eur"
        if max_redemptions is not None:
            params["max_redemptions"] = max_redemptions
        try:
            coupon = stripe.Coupon.create(**params)
        except stripe.StripeError as exc:  # pragma: no cover - exercised via mock
            raise problem("payment_provider_error", str(exc)) from exc
        return coupon.id

    def delete_coupon(self, coupon_id: str) -> None:
        stripe = self._stripe()
        with contextlib.suppress(stripe.StripeError):  # best-effort
            stripe.Coupon.delete(coupon_id)

    def cancel_subscription(
        self, stripe_subscription_id: str, *, at_period_end: bool = True
    ) -> None:
        # cancel_at_period_end=True keeps the sub active until current_period_end, then Stripe
        # fires customer.subscription.deleted (handled by the webhook). No refund (ADR-059).
        stripe = self._stripe()
        try:
            stripe.Subscription.modify(stripe_subscription_id, cancel_at_period_end=at_period_end)
        except stripe.StripeError as exc:  # pragma: no cover - exercised via mock
            raise problem("payment_provider_error", str(exc)) from exc


def get_payment_provider() -> PaymentProvider:
    if get_settings().payment_is_real:
        return StripePaymentProvider()
    return StubPaymentProvider()
