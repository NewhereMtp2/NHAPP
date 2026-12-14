"""Versioned legal documents, their acceptances, and partners' own documents (ADR-103).

- `legal_documents`: New Here's CGU / CGV / privacy policy, one row per published version. The
  current version of a kind is its latest. A version flagged `requires_reacceptance` asks every
  existing member to accept it again on their next visit.
- `legal_acceptances`: who accepted which version, when, in which context — a member (user_id) or
  a guest (email). Append-only proof.
- `partner_documents`: a partner's own PDFs (CGV, image rights…), either the partner's defaults
  or specific to one event / offer, which then replaces the default of the same kind there.
"""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, uuid_pk

LEGAL_KINDS = ("cgu", "cgv", "privacy")
PARTNER_DOC_KINDS = ("cgv", "image_rights", "other")


class LegalDocument(Base):
    __tablename__ = "legal_documents"
    __table_args__ = (UniqueConstraint("kind", "version"),)

    id: Mapped[uuid.UUID] = uuid_pk()
    kind: Mapped[str] = mapped_column(String, index=True)  # cgu | cgv | privacy
    version: Mapped[int] = mapped_column(Integer)
    title: Mapped[str] = mapped_column(String)
    url: Mapped[str] = mapped_column(String)  # the page on newhere.fr or an uploaded PDF
    summary: Mapped[str | None] = mapped_column(Text, nullable=True)  # what changed
    requires_reacceptance: Mapped[bool] = mapped_column(Boolean, default=False)
    published_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    published_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class LegalAcceptance(Base):
    __tablename__ = "legal_acceptances"

    id: Mapped[uuid.UUID] = uuid_pk()
    document_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("legal_documents.id"), index=True)
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id"), nullable=True, index=True
    )
    email: Mapped[str | None] = mapped_column(String, nullable=True, index=True)  # guests
    context: Mapped[str] = mapped_column(String)  # signup | reaccept | guest
    accepted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class PartnerDocument(Base):
    __tablename__ = "partner_documents"

    id: Mapped[uuid.UUID] = uuid_pk()
    partner_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("partners.id"), index=True)
    event_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("events.id"), nullable=True, index=True
    )
    offer_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("offers.id"), nullable=True, index=True
    )
    kind: Mapped[str] = mapped_column(String)  # cgv | image_rights | other
    title: Mapped[str] = mapped_column(String)
    url: Mapped[str] = mapped_column(String)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
