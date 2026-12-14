"""Events = definition + occurrences (ADR-031).

A non-recurring event has exactly one occurrence. Registration, capacity, check-in,
participants, matching and tickets all key off the occurrence, never the event.
"""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, uuid_pk

# Definition-level lifecycle (ADR-072; `archived` added by ADR-073). Partner content passes through
# `pending_review` before an admin publishes; `rejected` carries a reason in `moderation_note`.
EVENT_STATUSES = ("draft", "pending_review", "published", "rejected", "archived")


class Event(Base, TimestampMixin):
    __tablename__ = "events"

    id: Mapped[uuid.UUID] = uuid_pk()
    city_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("cities.id"), index=True)  # tenant
    partner_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("partners.id"), nullable=True, index=True
    )
    title: Mapped[str] = mapped_column(String)
    slug: Mapped[str] = mapped_column(String, unique=True, index=True)
    # The slug this event used to answer to, kept so links already shared out (WhatsApp, the
    # WordPress embed) keep resolving after a re-slug (ADR-078). Non-unique on purpose: only
    # `slug` is authoritative, this is a fallback lookup.
    previous_slug: Mapped[str | None] = mapped_column(String, nullable=True, index=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    source_locale: Mapped[str] = mapped_column(String, default="fr")
    languages: Mapped[list[str]] = mapped_column(ARRAY(String), default=list)
    venue_name: Mapped[str | None] = mapped_column(String, nullable=True)
    address: Mapped[str | None] = mapped_column(String, nullable=True)
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    is_free: Mapped[bool] = mapped_column(Boolean, default=True)
    price_cents: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # Early-bird price and the moment it stops applying (ADR-085). Both or neither; the presale
    # only ever applies while it is *cheaper* than the standard price.
    presale_price_cents: Mapped[int | None] = mapped_column(Integer, nullable=True)
    presale_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    member_discount_pct: Mapped[int | None] = mapped_column(Integer, nullable=True)
    currency: Mapped[str | None] = mapped_column(String, nullable=True)
    recurrence_type: Mapped[str] = mapped_column(String, default="none")  # none|weekly|monthly
    recurrence_until: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    status: Mapped[str] = mapped_column(String, default="draft", index=True)
    # Rejection reason from partner-content review (ADR-072); null unless rejected.
    moderation_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Offer wizard (ADR-102): 'event' | 'course'; how it is paid ('free' | 'app' | 'onsite');
    # a per-event VAT override (None = the partner's regime); the partner's accuracy attestation;
    # kind-specific fields (course: sessions, level, course_language).
    kind: Mapped[str | None] = mapped_column(String, nullable=True)
    payment_mode: Mapped[str | None] = mapped_column(String, nullable=True)
    vat_rate: Mapped[str | None] = mapped_column(String, nullable=True)
    attested_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    details: Mapped[dict] = mapped_column(JSONB, default=dict, server_default="{}")
    tariffs: Mapped[list[EventTariff]] = relationship(
        "EventTariff",
        order_by="EventTariff.sort_order",
        cascade="all, delete-orphan",
        lazy="selectin",
    )
    # Privileged first-party prominence (ADR-048); only platform staff may set it.
    is_featured: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    source_type: Mapped[str] = mapped_column(String, default="manual")
    source_url: Mapped[str | None] = mapped_column(String, nullable=True)
    # Free-form themes extracted by the LLM beyond the controlled taxonomy (ADR-019) — an
    # embedding/interest-matching signal, not a filter facet.
    tags: Mapped[list[str]] = mapped_column(ARRAY(String), default=list, server_default="{}")
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class EventOccurrence(Base, TimestampMixin):
    __tablename__ = "event_occurrences"

    id: Mapped[uuid.UUID] = uuid_pk()
    event_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("events.id"), index=True)
    start_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    end_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    capacity: Mapped[int | None] = mapped_column(Integer, nullable=True)  # null = unlimited
    checkin_code: Mapped[str | None] = mapped_column(String, nullable=True)
    status: Mapped[str] = mapped_column(String, default="scheduled")  # scheduled|cancelled


class EventCategory(Base):
    """M2M event<->category; exactly one row per event has is_primary=true."""

    __tablename__ = "event_categories"
    __table_args__ = (UniqueConstraint("event_id", "category_id"),)

    id: Mapped[uuid.UUID] = uuid_pk()
    event_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("events.id"), index=True)
    category_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("categories.id"), index=True)
    is_primary: Mapped[bool] = mapped_column(Boolean, default=False)


class Image(Base):
    """Generic image storage so events/offers can carry several images."""

    __tablename__ = "images"

    id: Mapped[uuid.UUID] = uuid_pk()
    entity_type: Mapped[str] = mapped_column(String, index=True)  # 'event' | 'offer'
    entity_id: Mapped[uuid.UUID] = mapped_column(index=True)
    url: Mapped[str] = mapped_column(String)
    is_cover: Mapped[bool] = mapped_column(Boolean, default=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    # False = uploaded to our storage (MinIO); True = remote URL referenced from another site
    # (e.g. a scraped source's image). External URLs aren't deleted from our storage. (ADR-036)
    is_external: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class EventTariff(Base, TimestampMixin):
    """A named price with its own sale window — « Prévente », « Last minute »… (ADR-102). The
    buyer pays the cheapest tariff open right now; with none open, the event's standard price."""

    __tablename__ = "event_tariffs"

    id: Mapped[uuid.UUID] = uuid_pk()
    event_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("events.id"), index=True)
    name: Mapped[str] = mapped_column(String)
    price_cents: Mapped[int] = mapped_column(Integer)
    starts_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
