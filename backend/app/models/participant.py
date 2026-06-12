"""The single admission + attendance record per attendee per occurrence (ADR-024).

Created at registration (free) or at payment success (paid) — NOT only at check-in. Carries the
attendance lifecycle and feeds matching. Free admission has no order; paid admission is linked from
its `event_orders` row (order.participant_id). One row per account or per anonymous email per
occurrence (the unique constraints also make double-attendance impossible).
"""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, uuid_pk


class EventParticipant(Base, TimestampMixin):
    __tablename__ = "event_participants"
    __table_args__ = (
        UniqueConstraint("occurrence_id", "user_id"),
        UniqueConstraint("occurrence_id", "email"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    occurrence_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("event_occurrences.id"), index=True)
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id"), nullable=True, index=True
    )
    display_name: Mapped[str] = mapped_column(String)
    email: Mapped[str | None] = mapped_column(String, nullable=True)  # contact for anonymous
    access: Mapped[str] = mapped_column(String, default="free")  # free | paid
    is_matchable: Mapped[bool] = mapped_column(Boolean, default=False)
    visibility: Mapped[str] = mapped_column(String, default="default")
    status: Mapped[str] = mapped_column(String, default="registered")  # registered | cancelled
    attendance_status: Mapped[str] = mapped_column(
        String, default="registered"
    )  # registered | attended | no_show
    checked_in_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    checkin_method: Mapped[str | None] = mapped_column(String, nullable=True)  # qr | manual
    qr_code: Mapped[str | None] = mapped_column(String, nullable=True)  # paid admission deliverable
    # When the post-event "you can match" prompt was sent — dedup for the trigger (ADR-050).
    prompted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    event_rating: Mapped[int | None] = mapped_column(Integer, nullable=True)
    event_rating_comment: Mapped[str | None] = mapped_column(Text, nullable=True)
