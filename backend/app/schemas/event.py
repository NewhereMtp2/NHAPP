from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, Field, model_validator

from app.schemas.publisher import PublisherInfo


class OccurrenceResponse(BaseModel):
    id: uuid.UUID
    start_at: datetime
    end_at: datetime | None
    capacity: int | None
    seats_remaining: int | None
    is_sold_out: bool
    status: str
    participant_count: int = 0  # registered participants (drives edit-time removal guard, ADR-031)


class EventCategoryResponse(BaseModel):
    slug: str
    label: str
    is_primary: bool


class ImageResponse(BaseModel):
    id: uuid.UUID
    url: str
    is_cover: bool
    sort_order: int
    is_external: bool = False  # True = remote URL referenced from another site (ADR-036)


class ImageReorderRequest(BaseModel):
    """The gallery order the client wants (ADR-085). Omitted ids keep their place at the end,
    so a stale client can never silently drop an image."""

    entity_type: str  # 'event' | 'offer'
    entity_id: uuid.UUID
    image_ids: list[uuid.UUID]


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
    moderation_note: str | None = None  # rejection reason, shown to the partner (ADR-072)
    is_free: bool
    price_cents: int | None
    # What a buyer pays right now, early-bird included (ADR-085). `price_cents` stays the
    # standard price so the card can strike it through.
    effective_price_cents: int | None = None
    presale_price_cents: int | None = None
    presale_until: datetime | None = None
    # Subscriber discount on a paid event — surfaced on the card, not only the detail, so the
    # member benefit is visible while browsing (client feedback 2026-07-25).
    member_discount_pct: int | None = None
    # Premium price right now (ADR-090); None when the event carries no member benefit.
    member_price_cents: int | None = None
    payment_mode: str | None = None  # free | app | onsite (ADR-102)
    current_tariff_name: str | None = None  # the open named tariff, if any (ADR-102)
    primary_category_slug: str | None
    next_occurrence_start: datetime | None
    publisher: PublisherInfo
    is_featured: bool = False
    cover_url: str | None = None
    source_type: str = "manual"  # "manual" = first-party hand-made; else ingested (scraper/api…)
    # The organizer's own page, for ingested events. On the card too, not just the detail: a
    # scraped event has no NewHere seat to sell, so the card must point somewhere real (ADR-036).
    source_url: str | None = None
    embedded: bool = False  # has an IndexedEntity row → indexed in Qdrant (ADR-006); admin-only


class EventPage(BaseModel):
    """Offset-paginated page of event summaries (admin lists, ADR-064)."""

    items: list[EventSummary]
    total: int
    limit: int
    offset: int


class DocumentLink(BaseModel):
    """A partner PDF shown to members (CGV, image rights…, ADR-103)."""

    kind: str
    title: str
    url: str


class TariffResponse(BaseModel):
    """A named price with its sale window (ADR-102)."""

    name: str
    price_cents: int
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    is_open: bool = False


class EventDetail(BaseModel):
    id: uuid.UUID
    slug: str
    title: str
    description: str | None
    city_id: uuid.UUID
    partner_id: uuid.UUID | None
    publisher: PublisherInfo
    source_type: str  # "manual" = hand-made; "scraper" = curated/ingested (→ "Sélectionné par…")
    source_url: str | None = None  # origin page for an ingested event; NULL when hand-made
    source_locale: str
    display_locale: str  # locale the title/description are rendered in (ADR-022)
    languages: list[str]
    venue_name: str | None
    address: str | None
    is_free: bool
    price_cents: int | None
    effective_price_cents: int | None = None
    presale_price_cents: int | None = None
    presale_until: datetime | None = None
    member_discount_pct: int | None
    member_price_cents: int | None = None  # Premium price right now (ADR-090)
    currency: str | None
    recurrence_type: str
    status: str
    moderation_note: str | None = None  # rejection reason, shown to the partner (ADR-072)
    is_featured: bool = False
    categories: list[EventCategoryResponse]
    tags: list[str] = []  # free keywords set by the organiser (ADR-101)
    # Offer wizard (ADR-102): event | course, how it is paid, named tariffs, course details.
    kind: str | None = None
    payment_mode: str | None = None  # free | app | onsite
    tariffs: list[TariffResponse] = []
    current_tariff_name: str | None = None
    details: dict = {}
    # The partner's PDFs that apply here: event-specific, else its defaults (ADR-103).
    documents: list[DocumentLink] = []
    images: list[ImageResponse]
    occurrences: list[OccurrenceResponse]


class AdminEventOrder(BaseModel):
    """A paid ticket order for an event, for the refund-list back-office view (ADR-073). Carries
    the Stripe references so an operator can refund in the dashboard."""

    order_id: uuid.UUID
    occurrence_id: uuid.UUID
    start_at: datetime
    holder_name: str | None
    email: str | None
    amount_cents: int
    currency: str
    status: str  # paid | refunded
    stripe_checkout_session_id: str | None
    stripe_payment_intent_id: str | None
    stripe_refund_id: str | None = None  # set once refunded through the provider (ADR-088)
    refunded_at: datetime | None = None


class EventTranslation(BaseModel):
    """One stored translation of a field, for the manual-editing UI (ADR-022)."""

    field: str  # "title" | "description"
    locale: str
    text: str
    source: str  # "llm" | "human"


class EventTranslations(BaseModel):
    source_locale: str
    source_title: str
    source_description: str | None
    items: list[EventTranslation]


class EventTranslationUpdate(BaseModel):
    """A curated override for one non-source locale; only provided fields are set."""

    locale: str
    title: str | None = None
    description: str | None = None


class OccurrenceInput(BaseModel):
    """One explicit occurrence date for the custom-dates mode (ADR-031)."""

    start_at: datetime
    end_at: datetime | None = None


class RefundRequest(BaseModel):
    """Why the refund was issued — stored on the audit entry (ADR-088)."""

    reason: str | None = None
    # The partner caused this refund (an admin acting at its request): on a partner sale New Here
    # keeps its commission and payment fee (ADR-107). Default: New Here gives them back.
    partner_caused: bool = False


class CancelOccurrenceRequest(BaseModel):
    """Optional body of an admin occurrence cancel (ADR-107)."""

    partner_caused: bool = False


class DuplicateRequest(BaseModel):
    """Optional title for a copy (ADR-086); the caller supplies it so the "(copie)" suffix can be
    written in the user's own language."""

    title: str | None = None


class EventCreate(BaseModel):
    title: str
    description: str | None = None
    # Optional: defaults to the active city server-side (ADR-057); for partner events the city
    # is derived from the partner.
    city_id: uuid.UUID | None = None
    partner_id: uuid.UUID | None = None
    category_slugs: list[str] = Field(default_factory=list)
    primary_category_slug: str | None = None
    tags: list[str] = Field(default_factory=list)  # free keywords (ADR-101)
    languages: list[str] = Field(default_factory=list)
    venue_name: str | None = None
    address: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    is_free: bool = True
    price_cents: int | None = None
    presale_price_cents: int | None = Field(default=None, ge=0)
    presale_until: datetime | None = None
    member_discount_pct: int | None = Field(default=None, ge=0, le=100)
    currency: str | None = None
    # Occurrence dates — two mutually-exclusive modes (ADR-031):
    #  - a single `start_at` (+ optional weekly/monthly recurrence over the horizon), or
    #  - an explicit `occurrences` list of arbitrary dates (Mon+Wed+a one-off Friday…); recurrence
    #    is ignored and the event is stored as non-recurring (the horizon job won't extend it).
    recurrence_type: str = "none"
    recurrence_until: datetime | None = None
    start_at: datetime | None = None
    end_at: datetime | None = None
    occurrences: list[OccurrenceInput] | None = None
    capacity: int | None = None
    status: str = "draft"  # draft | published
    is_featured: bool = False  # privileged (ADR-048): staff-only, guarded in the service

    @model_validator(mode="after")
    def _require_dates(self) -> EventCreate:
        if not self.occurrences and self.start_at is None:
            raise ValueError("Provide either start_at or a non-empty occurrences list.")
        return self


class OccurrenceEdit(BaseModel):
    """One desired occurrence in an edit (ADR-031). `id` set → keep an existing occurrence; `id`
    null → add a new date. Existing occurrences omitted from the list are removed (only if they
    have no registered participants — else 409, use the cancel-occurrence flow)."""

    id: uuid.UUID | None = None
    start_at: datetime | None = None  # required only for new (id-less) occurrences
    end_at: datetime | None = None


class EventUpdate(BaseModel):
    title: str | None = None
    description: str | None = None
    venue_name: str | None = None
    address: str | None = None
    is_free: bool | None = None
    price_cents: int | None = None
    presale_price_cents: int | None = Field(default=None, ge=0)
    presale_until: datetime | None = None
    clear_presale: bool = False  # explicitly drop the early-bird window
    member_discount_pct: int | None = Field(default=None, ge=0, le=100)
    currency: str | None = None
    languages: list[str] | None = None
    status: str | None = None
    category_slugs: list[str] | None = None
    primary_category_slug: str | None = None
    tags: list[str] | None = None  # free keywords (ADR-101)
    is_featured: bool | None = None  # privileged (ADR-048): staff-only, guarded in the service
    # Add/remove occurrences (ADR-031). Reconciled by id; must keep ≥1; a removed occurrence with
    # registered participants is rejected (409 → cancel-occurrence flow).
    occurrences: list[OccurrenceEdit] | None = None
