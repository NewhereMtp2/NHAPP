from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, Field


class OfferSummary(BaseModel):
    id: uuid.UUID
    partner_id: uuid.UUID
    city_id: uuid.UUID
    title: str
    offer_type: str
    status: str
    starts_at: datetime | None
    ends_at: datetime | None
    redeemed_by_me: bool = False
    redemption_count: int | None = None  # populated on the partner surface only


class OfferDetail(BaseModel):
    id: uuid.UUID
    partner_id: uuid.UUID
    partner_name: str
    city_id: uuid.UUID
    title: str
    description: str | None
    source_locale: str
    offer_type: str
    status: str
    starts_at: datetime | None
    ends_at: datetime | None
    redemption_count: int = 0
    redeemed_by_me: bool = False


class OfferCreate(BaseModel):
    partner_id: uuid.UUID
    title: str
    description: str | None = None
    source_locale: str = "fr"
    offer_type: str = "local_promotion"
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    status: str = "draft"  # draft | published


class OfferUpdate(BaseModel):
    title: str | None = None
    description: str | None = None
    offer_type: str | None = None
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    status: str | None = None  # draft | published | archived


class OfferRedeemRequest(BaseModel):
    rating: int | None = Field(default=None, ge=1, le=5)
    comment: str | None = None


class OfferRedemptionResponse(BaseModel):
    offer_id: uuid.UUID
    status: str
    redeemed_at: datetime | None
    rating: int | None
    comment: str | None
