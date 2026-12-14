from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, EmailStr, Field

from app.schemas.event import DocumentLink


class PublicOccurrence(BaseModel):
    id: uuid.UUID
    start_at: datetime
    end_at: datetime | None
    seats_remaining: int | None
    is_sold_out: bool
    participant_count: int = 0  # « N participants » on the co-branded page (ADR-093)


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
    # Co-branding (porte B, ADR-093): the partner first, « Réservation via New Here » under it.
    # Null for NewHere's own events.
    partner_name: str | None = None
    partner_logo_url: str | None = None
    # The partner's CGV / image-rights PDFs that apply to this event (ADR-103).
    documents: list[DocumentLink] = []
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
    price_max_cents: int | None = None  # indicative range (ADR-102)
    payment_mode: str | None = None  # free | app | onsite (ADR-102)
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
    matching_consent: bool = False  # distinct matching consent, required with match_opt_in
    # Porte B (ADR-093): both boxes are mandatory; `ref` is the partner tracking code.
    adult_confirmed: bool = False
    terms_accepted: bool = False
    locale: str | None = None
    ref: str | None = Field(default=None, max_length=64)


class AnonymousRegisterResponse(BaseModel):
    id: uuid.UUID
    status: str


class AnonymousCheckoutRequest(BaseModel):
    name: str
    email: EmailStr
    match_opt_in: bool = False
    matching_consent: bool = False  # distinct matching consent, required with match_opt_in
    # Porte B (ADR-093): both boxes are mandatory; `ref` is the partner tracking code.
    adult_confirmed: bool = False
    terms_accepted: bool = False
    locale: str | None = None
    ref: str | None = Field(default=None, max_length=64)
    promo_code: str | None = None


class WaitlistRequest(BaseModel):
    email: EmailStr
    locale: str | None = None
    ref: str | None = Field(default=None, max_length=64)


class UnsubscribeRequest(BaseModel):
    email: EmailStr
    t: str = Field(max_length=64)


class GuestOrderStatus(BaseModel):
    """B-3 confirmation after a guest checkout (ADR-093). Reached with the order id from the
    Stripe return URL — an unguessable UUID, so the buyer's own email can be prefilled."""

    status: str  # pending | paid | refunded
    event_title: str
    start_at: datetime
    holder_name: str | None
    email: str | None
    amount_cents: int
    currency: str
    # True once the purchase is on an account (email already known, or activated since).
    has_account: bool
