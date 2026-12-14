"""Versioned legal documents and partner PDFs (ADR-103)."""

from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict


class LegalDocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    kind: str
    version: int
    title: str
    url: str
    summary: str | None = None
    requires_reacceptance: bool = False
    published_at: datetime


class LegalVersionAdmin(LegalDocumentOut):
    is_current: bool
    acceptances: int


class LegalPublish(BaseModel):
    kind: str  # cgu | cgv | privacy
    title: str
    url: str
    summary: str | None = None
    requires_reacceptance: bool = False


class LegalAccept(BaseModel):
    document_ids: list[uuid.UUID]


class PartnerDocumentIn(BaseModel):
    partner_id: uuid.UUID
    kind: str  # cgv | image_rights | other
    title: str
    url: str
    event_id: uuid.UUID | None = None
    offer_id: uuid.UUID | None = None


class PartnerDocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    partner_id: uuid.UUID
    event_id: uuid.UUID | None = None
    offer_id: uuid.UUID | None = None
    kind: str
    title: str
    url: str
    created_at: datetime


class DocumentLink(BaseModel):
    """A document shown to members on an event / offer."""

    kind: str
    title: str
    url: str
