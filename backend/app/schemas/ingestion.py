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
    tags: list[str] = Field(default_factory=list)  # free-form LLM themes (ADR-019), interest signal
    start_at: datetime | None = None
    venue_name: str | None = None
    address: str | None = None
    image_url: str | None = None  # remote cover image from the source, if any (ADR-036)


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
    tags: list[str] = Field(default_factory=list)
    start_at: datetime | None = None
    venue_name: str | None = None
    address: str | None = None
    image_url: str | None = None


class IngestRawRequest(BaseModel):
    source_id: uuid.UUID | None = None
    items: list[RawCandidate]


class ScrapedCandidate(BaseModel):
    """The extracted/normalized fields of a scraped event, for the admin review detail view."""

    title: str | None = None
    description: str | None = None
    category_slugs: list[str] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)
    start_at: datetime | None = None
    venue_name: str | None = None
    address: str | None = None
    image_url: str | None = None


class ScrapedEventResponse(BaseModel):
    id: uuid.UUID
    raw_title: str
    review_status: str
    duplicate_status: str
    similarity_score: float | None
    candidate_event_id: uuid.UUID | None
    source_url: str = ""
    source_name: str | None = None  # name of the ingestion source (the "scrape source")
    created_at: datetime | None = None  # when it was scraped/ingested
    raw_content: str | None = None  # unprocessed source text (the "voir plus" raw view)
    extracted: ScrapedCandidate = Field(default_factory=ScrapedCandidate)

    @classmethod
    def from_row(cls, row: object) -> ScrapedEventResponse:
        """Build from a ScrapedEvent ORM row, surfacing the extracted_json detail (ADR-036)."""
        source = getattr(row, "source", None)
        return cls(
            id=row.id,  # type: ignore[attr-defined]
            raw_title=row.raw_title,  # type: ignore[attr-defined]
            review_status=row.review_status,  # type: ignore[attr-defined]
            duplicate_status=row.duplicate_status,  # type: ignore[attr-defined]
            similarity_score=row.similarity_score,  # type: ignore[attr-defined]
            candidate_event_id=row.candidate_event_id,  # type: ignore[attr-defined]
            source_url=row.source_url or "",  # type: ignore[attr-defined]
            source_name=(source.name if source is not None else None),
            created_at=row.created_at,  # type: ignore[attr-defined]
            raw_content=row.raw_content,  # type: ignore[attr-defined]
            extracted=ScrapedCandidate.model_validate(row.extracted_json or {}),  # type: ignore[attr-defined]
        )
