from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, Field

from app.schemas.publisher import PublisherInfo


class OccurrenceResponse(BaseModel):
    id: uuid.UUID
    start_at: datetime
    end_at: datetime | None
    capacity: int | None
    seats_remaining: int | None
    is_sold_out: bool
    status: str


class EventCategoryResponse(BaseModel):
    slug: str
    label: str
    is_primary: bool


class ImageResponse(BaseModel):
    id: uuid.UUID
    url: str
    is_cover: bool
    sort_order: int


class ImageAttachRequest(BaseModel):
    entity_type: str  # 'event' | 'offer'
    entity_id: uuid.UUID
    url: str
    is_cover: bool = False
    sort_order: int = 0


class EventSummary(BaseModel):
    id: uuid.UUID
    slug: str
    title: str
    city_id: uuid.UUID
    status: str
    is_free: bool
    price_cents: int | None
    primary_category_slug: str | None
    next_occurrence_start: datetime | None
    publisher: PublisherInfo
    is_featured: bool = False
    cover_url: str | None = None


class EventDetail(BaseModel):
    id: uuid.UUID
    slug: str
    title: str
    description: str | None
    city_id: uuid.UUID
    partner_id: uuid.UUID | None
    publisher: PublisherInfo
    source_locale: str
    languages: list[str]
    venue_name: str | None
    address: str | None
    is_free: bool
    price_cents: int | None
    member_discount_pct: int | None
    currency: str | None
    recurrence_type: str
    status: str
    is_featured: bool = False
    categories: list[EventCategoryResponse]
    images: list[ImageResponse]
    occurrences: list[OccurrenceResponse]


class EventCreate(BaseModel):
    title: str
    description: str | None = None
    # Optional: defaults to the active city server-side (ADR-057); for partner events the city
    # is derived from the partner.
    city_id: uuid.UUID | None = None
    partner_id: uuid.UUID | None = None
    category_slugs: list[str] = Field(default_factory=list)
    primary_category_slug: str | None = None
    languages: list[str] = Field(default_factory=list)
    venue_name: str | None = None
    address: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    is_free: bool = True
    price_cents: int | None = None
    member_discount_pct: int | None = Field(default=None, ge=0, le=100)
    currency: str | None = None
    recurrence_type: str = "none"
    recurrence_until: datetime | None = None
    start_at: datetime
    end_at: datetime | None = None
    capacity: int | None = None
    status: str = "draft"  # draft | published
    is_featured: bool = False  # privileged (ADR-048): staff-only, guarded in the service


class EventUpdate(BaseModel):
    title: str | None = None
    description: str | None = None
    venue_name: str | None = None
    address: str | None = None
    is_free: bool | None = None
    price_cents: int | None = None
    member_discount_pct: int | None = Field(default=None, ge=0, le=100)
    currency: str | None = None
    languages: list[str] | None = None
    status: str | None = None
    category_slugs: list[str] | None = None
    primary_category_slug: str | None = None
    is_featured: bool | None = None  # privileged (ADR-048): staff-only, guarded in the service
