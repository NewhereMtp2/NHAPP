from __future__ import annotations

import uuid
from datetime import datetime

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


class SubscriptionStatusResponse(BaseModel):
    status: str  # 'none' | 'incomplete' | 'active' | 'canceled'
    is_active: bool  # access currently granted (within the paid period)
    # Plan tier (ADR-090): 'premium' while a paid subscription is active, else 'free'.
    tier: str = "free"
    plan: str | None = None
    current_period_end: datetime | None = None
    # scheduled to end at current_period_end, no renewal (ADR-059)
    cancel_at_period_end: bool = False
    canceled_at: datetime | None = None
