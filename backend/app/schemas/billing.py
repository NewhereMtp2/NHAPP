from __future__ import annotations

import uuid

from pydantic import BaseModel


class SubscriptionCheckoutRequest(BaseModel):
    plan: str  # 'monthly' | 'semiannual'
    promo_code: str | None = None


class TicketCheckoutRequest(BaseModel):
    promo_code: str | None = None
    match_opt_in: bool = False  # appear in this event's match list (per-event choice, ADR-024)


class CheckoutResponse(BaseModel):
    checkout_url: str
    session_id: str
    subscription_id: uuid.UUID | None = None
    order_id: uuid.UUID | None = None
    amount_cents: int | None = None


class DevStripeCompleteRequest(BaseModel):
    kind: str  # 'subscription' | 'order'
    id: uuid.UUID
