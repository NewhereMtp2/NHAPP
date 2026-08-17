"""Ingestion sources registry + scraped candidate events (ADR-036/029).

Source-agnostic: any source feeds a single normalized candidate contract via a per-type
adapter. The registry is config-driven so sources can be added/toggled without redeploy.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, uuid_pk


class Source(Base, TimestampMixin):
    __tablename__ = "sources"

    id: Mapped[uuid.UUID] = uuid_pk()
    name: Mapped[str] = mapped_column(String)
    type: Mapped[str] = mapped_column(String)  # 'scraper' | 'ics' | 'api' | 'manual'
    adapter_key: Mapped[str] = mapped_column(String)
    city_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("cities.id"), nullable=True, index=True
    )
    config: Mapped[dict] = mapped_column(JSONB, default=dict)
    schedule: Mapped[str | None] = mapped_column(String, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    last_run_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class ScrapedEvent(Base):
    __tablename__ = "scraped_events"

    id: Mapped[uuid.UUID] = uuid_pk()
    source_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("sources.id"), nullable=True, index=True
    )
    source: Mapped[Source | None] = relationship("Source", lazy="joined")
    source_url: Mapped[str] = mapped_column(String)
    raw_title: Mapped[str] = mapped_column(String)
    raw_content: Mapped[str | None] = mapped_column(Text, nullable=True)
    extracted_json: Mapped[dict] = mapped_column(JSONB, default=dict)
    candidate_event_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("events.id"), nullable=True
    )
    review_status: Mapped[str] = mapped_column(String, default="pending", index=True)
    duplicate_status: Mapped[str] = mapped_column(String, default="unique")
    duplicate_of_event_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("events.id"), nullable=True
    )
    # Eagerly loaded so the review queue can name the suspected duplicate instead of just
    # asserting there is one (ADR-084).
    duplicate_of: Mapped[Any] = relationship(
        "Event", foreign_keys=[duplicate_of_event_id], lazy="joined"
    )
    similarity_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    reviewed_by: Mapped[uuid.UUID | None] = mapped_column(nullable=True)
