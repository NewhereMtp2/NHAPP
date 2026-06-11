from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, Field


class NormalizedCandidate(BaseModel):
    """Source-agnostic normalized candidate contract (ADR-036).

    Any adapter (scraper/ics/api/manual) maps its raw input to this single shape; the
    downstream pipeline is identical regardless of source.
    """

    source_url: str
    raw_title: str
    raw_content: str | None = None
    title: str
    description: str | None = None
    city_slug: str
    category_slugs: list[str] = Field(default_factory=list)
    start_at: datetime | None = None
    venue_name: str | None = None
    address: str | None = None


class IngestRequest(BaseModel):
    source_id: uuid.UUID | None = None
    candidates: list[NormalizedCandidate]


class RawCandidate(BaseModel):
    """Unstructured source item (ADR-054): raw text the LLM must structure into normalized fields.
    The `structure()` step derives title/description; the rest of the pipeline is unchanged."""

    source_url: str
    raw_title: str
    raw_content: str | None = None
    city_slug: str
    category_slugs: list[str] = Field(default_factory=list)
    start_at: datetime | None = None
    venue_name: str | None = None
    address: str | None = None


class IngestRawRequest(BaseModel):
    source_id: uuid.UUID | None = None
    items: list[RawCandidate]


class ScrapedEventResponse(BaseModel):
    id: uuid.UUID
    raw_title: str
    review_status: str
    duplicate_status: str
    similarity_score: float | None
    candidate_event_id: uuid.UUID | None
