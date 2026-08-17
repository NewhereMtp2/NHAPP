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
    """A partner-created discount (partner.md): a single-use subscription coupon, or a %/fixed
    coupon scoped to one of the partner's paid events with a manageable redeem count."""

    partner_id: uuid.UUID
    code: str
    kind: str = "account_signup"  # account_signup | event_payment | offer_redemption
    discount_type: str = "percent"  # percent | amount
    discount_value: int = Field(ge=0, default=20)  # percent 0-100, or cents for amount
    currency: str | None = None  # required for an amount discount
    event_id: uuid.UUID | None = None  # required for event_payment (an owned paid event)
    offer_id: uuid.UUID | None = None  # required for offer_redemption (an owned offer)
    max_uses: int | None = None  # redeem count; account_signup is forced to 1
    valid_until: datetime | None = None


class PromoResponse(BaseModel):
    id: uuid.UUID
    code: str
    kind: str
    discount_type: str
    discount_value: int
    currency: str | None = None
    owner_partner_id: uuid.UUID | None = None
    event_id: uuid.UUID | None = None
    offer_id: uuid.UUID | None = None
    max_uses: int | None = None
    used_count: int = 0
    status: str
    stripe_coupon_id: str | None
