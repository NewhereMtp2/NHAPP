from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, Field


class PromoCreate(BaseModel):
    code: str
    kind: str  # account_signup | event_payment
    discount_type: str  # percent | amount
    discount_value: int = Field(ge=0)  # 0-100 for percent, cents for amount
    currency: str | None = None  # required for amount
    city_id: uuid.UUID | None = None  # defaults to the active city (ADR-057)
    event_id: uuid.UUID | None = None  # scope an event_payment promo to one event
    max_uses: int | None = None
    valid_from: datetime | None = None
    valid_until: datetime | None = None


class PartnerPromoCreate(BaseModel):
    """A partner-created subscription discount (account_signup, percent) — partner.md."""

    partner_id: uuid.UUID
    code: str
    discount_value: int = Field(ge=0, le=100, default=20)  # percent off the subscription
    max_uses: int | None = None
    valid_until: datetime | None = None


class PromoResponse(BaseModel):
    id: uuid.UUID
    code: str
    kind: str
    discount_type: str
    discount_value: int
    owner_partner_id: uuid.UUID | None = None
    max_uses: int | None = None
    used_count: int = 0
    status: str
    stripe_coupon_id: str | None
