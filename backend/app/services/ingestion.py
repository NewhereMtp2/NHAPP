"""Ingestion pipeline (ADR-036/029/022): validate normalized candidates, dedup stub,
admin review, approve→event + translation stub. Source-agnostic downstream."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.authz import assert_same_city
from app.core.logging import get_logger
from app.core.problem import ProblemException
from app.models.city import City
from app.models.event import Event
from app.models.source import ScrapedEvent
from app.models.translation import ContentTranslation
from app.providers.llm import get_llm_provider
from app.schemas.event import EventCreate
from app.schemas.ingestion import NormalizedCandidate
from app.services.events import create_event

logger = get_logger("app.ingestion")
TARGET_LOCALES = ("fr", "en", "es")


def _dedup(
    db: Session, candidate: NormalizedCandidate
) -> tuple[str, uuid.UUID | None, float | None]:
    """Pre-filter on city + title; an exact title match suggests a duplicate (ADR-029)."""
    city = db.execute(select(City).where(City.slug == candidate.city_slug)).scalar_one_or_none()
    if city is None:
        return "unique", None, None
    existing = db.execute(
        select(Event).where(
            Event.city_id == city.id,
            func.lower(Event.title) == candidate.title.lower(),
        )
    ).scalar_one_or_none()
    if existing is not None:
        return "duplicate_suggested", existing.id, 1.0
    return "unique", None, None


def ingest_candidates(
    db: Session, source_id: uuid.UUID | None, candidates: list[NormalizedCandidate]
) -> list[ScrapedEvent]:
    rows: list[ScrapedEvent] = []
    for candidate in candidates:
        dup_status, dup_of, score = _dedup(db, candidate)
        row = ScrapedEvent(
            source_id=source_id,
            source_url=candidate.source_url,
            raw_title=candidate.raw_title,
            raw_content=candidate.raw_content,
            extracted_json=candidate.model_dump(mode="json"),
            review_status="pending",
            duplicate_status=dup_status,
            duplicate_of_event_id=dup_of,
            similarity_score=score,
        )
        db.add(row)
        rows.append(row)
    db.flush()
    logger.info(
        "candidates_ingested",
        extra={
            "extra_fields": {"source_id": str(source_id) if source_id else None, "count": len(rows)}
        },
    )
    return rows


def list_queue(db: Session, current_user: CurrentUser) -> list[ScrapedEvent]:
    return list(
        db.execute(
            select(ScrapedEvent)
            .where(ScrapedEvent.review_status == "pending")
            .order_by(ScrapedEvent.created_at.desc())
        ).scalars()
    )


def _generate_translations(
    db: Session, entity_id: uuid.UUID, fields: dict[str, str], source_locale: str
) -> None:
    llm = get_llm_provider()
    now = datetime.now(UTC)
    for field, text in fields.items():
        if not text:
            continue
        for locale in TARGET_LOCALES:
            if locale == source_locale:
                continue
            db.add(
                ContentTranslation(
                    entity_type="event",
                    entity_id=entity_id,
                    field=field,
                    locale=locale,
                    text=llm.translate(text, locale),
                    source="llm",
                    model=llm.model,
                    status="done",
                    source_updated_at=now,
                )
            )
    db.flush()


def approve_scraped_event(db: Session, current_user: CurrentUser, scraped_id: uuid.UUID) -> Event:
    scraped = db.get(ScrapedEvent, scraped_id)
    if scraped is None:
        raise ProblemException(404, "not_found", "Not Found", "Scraped event not found.")
    if scraped.review_status == "approved":
        raise ProblemException(409, "already_reviewed", "Conflict", "Already approved.")

    data = scraped.extracted_json
    city = db.execute(select(City).where(City.slug == data["city_slug"])).scalar_one_or_none()
    if city is None:
        raise ProblemException(422, "invalid_city", "Unprocessable Entity", "Unknown city.")
    assert_same_city(current_user, city.id)
    if not data.get("start_at"):
        raise ProblemException(
            422, "missing_start", "Unprocessable Entity", "Candidate has no start date."
        )

    body = EventCreate(
        title=data["title"],
        description=data.get("description"),
        city_id=city.id,
        category_slugs=data.get("category_slugs") or [],
        venue_name=data.get("venue_name"),
        address=data.get("address"),
        recurrence_type="none",
        start_at=data["start_at"],
        status="published",
    )
    event = create_event(db, current_user, body)
    event.source_type = "scraper"
    event.source_url = scraped.source_url

    scraped.candidate_event_id = event.id
    scraped.review_status = "approved"
    scraped.reviewed_at = datetime.now(UTC)
    scraped.reviewed_by = current_user.id
    db.flush()

    _generate_translations(
        db,
        event.id,
        {"title": event.title, "description": event.description or ""},
        event.source_locale,
    )
    logger.info(
        "scraped_event_approved",
        extra={"extra_fields": {"scraped_id": str(scraped_id), "event_id": str(event.id)}},
    )
    return event


def reject_scraped_event(
    db: Session, current_user: CurrentUser, scraped_id: uuid.UUID
) -> ScrapedEvent:
    scraped = db.get(ScrapedEvent, scraped_id)
    if scraped is None:
        raise ProblemException(404, "not_found", "Not Found", "Scraped event not found.")
    scraped.review_status = "rejected"
    scraped.reviewed_at = datetime.now(UTC)
    scraped.reviewed_by = current_user.id
    db.flush()
    logger.info("scraped_event_rejected", extra={"extra_fields": {"scraped_id": str(scraped_id)}})
    return scraped
