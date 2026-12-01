"""Arrival-journey reminders sent (M2–M7 + waitlist, ADR-094): dedup + the one-a-day cap."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, uuid_pk


class JourneyMessage(Base):
    __tablename__ = "journey_messages"
    __table_args__ = (UniqueConstraint("code", "recipient", "occurrence_id"),)

    id: Mapped[uuid.UUID] = uuid_pk()
    code: Mapped[str] = mapped_column(String)  # M2 | M3 | M5 | M6 | WAITLIST
    recipient: Mapped[str] = mapped_column(String, index=True)  # lower-cased email
    user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    occurrence_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("event_occurrences.id"), nullable=True
    )
    sent_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
