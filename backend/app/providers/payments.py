"""Payment provider port + stub.

Stub returns a fake Checkout URL and session id; nothing is charged. The real Stripe
SDK is structured but not wired (TODO(real)). The dev webhook simulator
(/dev/stripe/complete) stands in for Stripe events in stub mode.
"""

from __future__ import annotations

import secrets
from dataclasses import dataclass
from typing import Protocol

from app.core.config import get_settings


@dataclass
class CheckoutSession:
    session_id: str
    url: str


class PaymentProvider(Protocol):
    def create_checkout_session(self, *, reference: str, mode: str) -> CheckoutSession:
        """Create a checkout session for a subscription or a ticket order."""
        ...


class StubPaymentProvider:
    def create_checkout_session(self, *, reference: str, mode: str) -> CheckoutSession:
        session_id = f"cs_stub_{secrets.token_hex(8)}"
        # A fake URL the frontend can treat as the redirect target.
        return CheckoutSession(
            session_id=session_id,
            url=f"https://stub.checkout.local/{mode}/{reference}?session={session_id}",
        )


class StripePaymentProvider:
    def create_checkout_session(
        self, *, reference: str, mode: str
    ) -> CheckoutSession:  # pragma: no cover
        # TODO(real): stripe.checkout.Session.create(...) with line items / price ids.
        raise NotImplementedError("Stripe checkout not enabled in stub mode")


def get_payment_provider() -> PaymentProvider:
    if get_settings().is_stub:
        return StubPaymentProvider()
    return StripePaymentProvider()
