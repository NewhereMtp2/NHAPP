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
    # The cover image was missing from this payload, so the widget on the corporate site showed
    # a title and a form and no picture at all (client feedback 2026-08-17).
    cover_url: str | None = None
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


class PublicEventCard(BaseModel):
    """One event in the public embeddable list (ADR-077). Facial price + the member discount, so
    an outside visitor sees what a membership would save them."""

    slug: str
    title: str
    description: str | None = None
    cover_url: str | None = None
    venue_name: str | None = None
    primary_category_slug: str | None = None
    next_occurrence_start: datetime | None = None
    is_free: bool
    price_cents: int | None
    member_discount_pct: int | None = None
    currency: str | None = None
    is_registerable: bool = True
    publisher_name: str | None = None


class PublicEventPage(BaseModel):
    items: list[PublicEventCard]
    total: int
    limit: int
    offset: int


class PublicOfferCard(BaseModel):
    """One offer in the public embeddable list (ADR-077)."""

    id: uuid.UUID
    title: str
    description: str | None = None
    cover_url: str | None = None
    offer_type: str
    price_cents: int | None = None
    discount_pct: int | None = None
    gift_text: str | None = None
    affiliate_url: str | None = None
    ends_at: datetime | None = None
    publisher_name: str | None = None


class PublicOfferPage(BaseModel):
    items: list[PublicOfferCard]
    total: int
    limit: int
    offset: int


class PublicCategory(BaseModel):
    """Filter vocabulary for the public event list; the app's taxonomy needs auth (ADR-019)."""

    slug: str
    label: str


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
