from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, Field

from app.schemas.event import DocumentLink, ImageResponse
from app.schemas.publisher import PublisherInfo


class OfferSummary(BaseModel):
    id: uuid.UUID
    partner_id: uuid.UUID | None  # None = NewHere first-party (ADR-048)
    city_id: uuid.UUID
    title: str
    # What the offer actually is, in the member's language. It was detail-only, so the catalogue
    # showed a title and a price with nothing explaining the service (client feedback 2026-08-17).
    description: str | None = None
    offer_type: str
    status: str
    moderation_note: str | None = None  # rejection reason, shown to the partner (ADR-072)
    price_cents: int | None = None  # facial price (non-member); display-only, EUR at MVP
    price_max_cents: int | None = None  # top of an indicative range (ADR-102)
    kind: str | None = None  # service | product | deal; null = legacy (ADR-102)
    payment_mode: str | None = None  # free | app | onsite (ADR-102)
    details: dict = {}  # kind-specific fields (ADR-102)
    discount_pct: int | None = None  # member discount % (local_promotion)
    # Beta tiers (ADR-090): a discount-only benefit is Premium; a welcome gift stays free.
    requires_premium: bool = False
    gift_text: str | None = None  # free gift, if any
    affiliate_url: str | None = None  # destination of an affiliate_link offer
    starts_at: datetime | None
    ends_at: datetime | None
    publisher: PublisherInfo
    is_featured: bool = False
    cover_url: str | None = None
    redeemed_by_me: bool = False
    my_times_used: int = 0  # how many times the current user has used it
    redemption_count: int | None = None  # total uses (members see it too for social proof)


class OfferPage(BaseModel):
    """Offset-paginated page of offer summaries (admin lists, ADR-064)."""

    items: list[OfferSummary]
    total: int
    limit: int
    offset: int


class OfferDetail(BaseModel):
    id: uuid.UUID
    partner_id: uuid.UUID | None  # None = NewHere first-party (ADR-048)
    partner_name: str
    publisher: PublisherInfo
    city_id: uuid.UUID
    title: str
    description: str | None
    source_locale: str
    offer_type: str
    status: str
    moderation_note: str | None = None  # rejection reason, shown to the partner (ADR-072)
    price_max_cents: int | None = None  # top of an indicative range (ADR-102)
    kind: str | None = None
    payment_mode: str | None = None
    details: dict = {}
    documents: list[DocumentLink] = []  # partner PDFs that apply (ADR-103)
    price_cents: int | None = None  # facial price (non-member); display-only, EUR at MVP
    discount_pct: int | None = None
    requires_premium: bool = False  # ADR-090
    gift_text: str | None = None
    affiliate_url: str | None = None  # destination of an affiliate_link offer
    starts_at: datetime | None
    ends_at: datetime | None
    is_featured: bool = False
    images: list[ImageResponse] = []
    redemption_count: int = 0  # total uses across all members (summary screen, user.md)
    redeemed_by_me: bool = False
    my_times_used: int = 0  # the current user's own use count


class OfferCreate(BaseModel):
    partner_id: uuid.UUID | None = None  # omit → NewHere first-party offer (admin only, ADR-048)
    city_id: uuid.UUID | None = None  # required when partner_id is omitted (no partner to derive)
    title: str
    description: str | None = None
    source_locale: str = "fr"
    offer_type: str = "local_promotion"
    price_cents: int | None = Field(default=None, ge=0)
    discount_pct: int | None = Field(default=None, ge=0, le=100)
    gift_text: str | None = None
    affiliate_url: str | None = None  # staff-only, and only on an affiliate_link offer
    starts_at: datetime | None = None
    ends_at: datetime | None = None  # null = no end date
    status: str = "draft"  # draft | published
    is_featured: bool = False  # privileged (ADR-048): staff-only, guarded in the service


class OfferUpdate(BaseModel):
    title: str | None = None
    description: str | None = None
    offer_type: str | None = None
    price_cents: int | None = Field(default=None, ge=0)
    clear_price_cents: bool = False  # explicitly drop the facial price
    discount_pct: int | None = Field(default=None, ge=0, le=100)
    gift_text: str | None = None
    affiliate_url: str | None = None  # staff-only, and only on an affiliate_link offer
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    clear_ends_at: bool = False  # explicitly drop the end date (null = no end date)
    status: str | None = None  # draft | published | archived
    is_featured: bool | None = None  # privileged (ADR-048): staff-only, guarded in the service


class OfferRedeemRequest(BaseModel):
    rating: int | None = Field(default=None, ge=1, le=5)
    comment: str | None = None
    # A partner-issued coupon for this very offer (ADR-085); optional, the offer stays redeemable
    # without one.
    promo_code: str | None = None


class OfferRedemptionResponse(BaseModel):
    offer_id: uuid.UUID
    status: str
    times_used: int
    redeemed_at: datetime | None
    rating: int | None
    comment: str | None
    promo_code: str | None = None  # the coupon accepted on this redeem, if any (ADR-085)


class OfferBroadcastAudience(BaseModel):
    """Audience selector (ADR-026): all users, a manual subset, or filtered."""

    scope: str = "all"  # all | manual | filtered
    user_ids: list[uuid.UUID] | None = None  # for scope=manual
    city_id: uuid.UUID | None = None  # for scope=filtered
    categories: list[str] | None = None  # preferred-category slugs, scope=filtered
    locale: str | None = None  # scope=filtered


class OfferBroadcastRequest(BaseModel):
    channel: str  # email | whatsapp
    email_body: str | None = None  # free text (email), translated per recipient (ADR-022)
    email_body_locale: str = "fr"
    template_id: uuid.UUID | None = None  # approved template (whatsapp)
    audience: OfferBroadcastAudience = OfferBroadcastAudience()


class OfferBroadcastResponse(BaseModel):
    id: uuid.UUID
    offer_id: uuid.UUID
    channel: str
    recipient_count: int
    status: str
