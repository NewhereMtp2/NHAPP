"""Registrations are per occurrence (ADR-031). Anonymous (user_id null) come from the
public iframe surface (ADR-017); name+email are collected and feed check-in + matching.
"""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, uuid_pk


class EventRegistration(Base, TimestampMixin):
    __tablename__ = "event_registrations"
    __table_args__ = (
        UniqueConstraint("occurrence_id", "user_id"),
        UniqueConstraint("occurrence_id", "email"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    occurrence_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("event_occurrences.id"), index=True)
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id"), nullable=True, index=True
    )
    holder_name: Mapped[str | None] = mapped_column(String, nullable=True)
    email: Mapped[str | None] = mapped_column(String, nullable=True)
    match_opt_in: Mapped[bool] = mapped_column(Boolean, default=False)
    status: Mapped[str] = mapped_column(String, default="registered")  # registered | cancelled
    visibility: Mapped[str] = mapped_column(String, default="default")
    attendance_status: Mapped[str] = mapped_column(
        String, default="registered"
    )  # registered | attended | no_show
    checked_in_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    checkin_method: Mapped[str | None] = mapped_column(String, nullable=True)  # qr | manual
