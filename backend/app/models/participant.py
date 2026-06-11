"""Canonical attendee identity per occurrence, unifying accounts + anonymous holders so
matching can mix them (ADR-024). Populated on check-in. Matching itself is deferred (M8)."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, uuid_pk


class EventParticipant(Base):
    __tablename__ = "event_participants"
    __table_args__ = (UniqueConstraint("occurrence_id", "source", "source_id"),)

    id: Mapped[uuid.UUID] = uuid_pk()
    occurrence_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("event_occurrences.id"), index=True)
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id"), nullable=True, index=True
    )
    display_name: Mapped[str] = mapped_column(String)
    source: Mapped[str] = mapped_column(String)  # 'registration' | 'ticket'
    source_id: Mapped[uuid.UUID] = mapped_column()
    is_matchable: Mapped[bool] = mapped_column(Boolean, default=False)
    # When the post-event "you can match" prompt was sent — dedup for the trigger (ADR-050).
    prompted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    event_rating: Mapped[int | None] = mapped_column(Integer, nullable=True)
    event_rating_comment: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
