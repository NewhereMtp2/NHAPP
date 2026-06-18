from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, Field

from app.schemas.event import ImageResponse
from app.schemas.publisher import PublisherInfo


class OfferSummary(BaseModel):
    id: uuid.UUID
    partner_id: uuid.UUID | None  # None = NewHere first-party (ADR-048)
    city_id: uuid.UUID
    title: str
    offer_type: str
    status: str
    starts_at: datetime | None
    ends_at: datetime | None
    publisher: PublisherInfo
    is_featured: bool = False
    cover_url: str | None = None
    redeemed_by_me: bool = False
    redemption_count: int | None = None  # populated on the partner surface only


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
    starts_at: datetime | None
    ends_at: datetime | None
    is_featured: bool = False
    images: list[ImageResponse] = []
    redemption_count: int = 0
    redeemed_by_me: bool = False


class OfferCreate(BaseModel):
    partner_id: uuid.UUID | None = None  # omit → NewHere first-party offer (admin only, ADR-048)
    city_id: uuid.UUID | None = None  # required when partner_id is omitted (no partner to derive)
    title: str
    description: str | None = None
    source_locale: str = "fr"
    offer_type: str = "local_promotion"
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    status: str = "draft"  # draft | published
    is_featured: bool = False  # privileged (ADR-048): staff-only, guarded in the service


class OfferUpdate(BaseModel):
    title: str | None = None
    description: str | None = None
    offer_type: str | None = None
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    status: str | None = None  # draft | published | archived
    is_featured: bool | None = None  # privileged (ADR-048): staff-only, guarded in the service


class OfferRedeemRequest(BaseModel):
    rating: int | None = Field(default=None, ge=1, le=5)
    comment: str | None = None


class OfferRedemptionResponse(BaseModel):
    offer_id: uuid.UUID
    status: str
    redeemed_at: datetime | None
    rating: int | None
    comment: str | None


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
