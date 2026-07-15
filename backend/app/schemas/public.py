from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, EmailStr


class PublicOccurrence(BaseModel):
    id: uuid.UUID
    start_at: datetime
    end_at: datetime | None
    seats_remaining: int | None
    is_sold_out: bool


class PublicEventDetail(BaseModel):
    slug: str
    title: str
    description: str | None
    venue_name: str | None
    address: str | None
    is_free: bool
    price_cents: int | None  # facial price only (no member discount, ADR-017)
    currency: str | None
    # An ingested event cannot be registered here (ADR-036): the widget links out instead.
    is_registerable: bool = True
    source_url: str | None = None
    occurrences: list[PublicOccurrence]


class AnonymousRegisterRequest(BaseModel):
    name: str
    email: EmailStr
    match_opt_in: bool = False


class AnonymousRegisterResponse(BaseModel):
    id: uuid.UUID
    status: str


class AnonymousCheckoutRequest(BaseModel):
    name: str
    email: EmailStr
    match_opt_in: bool = False
    promo_code: str | None = None
