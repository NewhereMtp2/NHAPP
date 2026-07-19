"""Post-event matching: directed intents and the reciprocal matches they create (ADR-024).

A match is type-agnostic: each side keeps the relationship type it expressed toward the other. The
pair is stored canonically (participant_a_id < participant_b_id as text) so a couple has exactly
one `matches` row regardless of who acted first.
"""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, uuid_pk

RELATIONSHIP_TYPES = ("friend", "pro", "romantic")
# FR labels for admin-facing text (the activity feed); the SPA has its own label map.
RELATIONSHIP_LABELS_FR = {"friend": "ami", "pro": "pro", "romantic": "romantique"}


class MatchIntent(Base):
    __tablename__ = "match_intents"
    __table_args__ = (
        UniqueConstraint("occurrence_id", "from_participant_id", "to_participant_id"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    occurrence_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("event_occurrences.id"), index=True)
    from_participant_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("event_participants.id"), index=True
    )
    to_participant_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("event_participants.id"), index=True
    )
    relationship_type: Mapped[str] = mapped_column(String)  # friend | pro | romantic
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class MatchAccessToken(Base):
    """Scoped, expiring magic-link token letting an anonymous attendee reach the matching
    surface only — bypasses the subscription gate, never exposes full app data (ADR-024)."""

    __tablename__ = "match_access_tokens"

    id: Mapped[uuid.UUID] = uuid_pk()
    token: Mapped[str] = mapped_column(String, unique=True, index=True)
    event_participant_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("event_participants.id"), index=True
    )
    email: Mapped[str] = mapped_column(String)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class Match(Base):
    __tablename__ = "matches"
    __table_args__ = (UniqueConstraint("occurrence_id", "participant_a_id", "participant_b_id"),)

    id: Mapped[uuid.UUID] = uuid_pk()
    occurrence_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("event_occurrences.id"), index=True)
    participant_a_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("event_participants.id"))
    participant_b_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("event_participants.id"))
    type_a: Mapped[str] = mapped_column(String)  # type a expressed toward b
    type_b: Mapped[str] = mapped_column(String)  # type b expressed toward a
    status: Mapped[str] = mapped_column(String, default="matched")  # matched | closed
    matched_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
