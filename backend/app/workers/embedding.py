"""Embedding worker (runs as a FastAPI service, ADR-004).

Embeds published events and upserts them to Qdrant with a city/category/language payload.
Qdrant is derived and rebuildable from Postgres (ADR-006).
"""

from __future__ import annotations

from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.logging import get_logger
from app.models.category import Category
from app.models.embedding import EmbeddingJob, IndexedEntity
from app.models.event import Event, EventCategory, EventOccurrence
from app.providers.embeddings import get_embedding_provider
from app.providers.vectors import EVENTS_COLLECTION, VectorIndex

logger = get_logger("app.embedding")


def _event_text(db: Session, event: Event, slugs: list[str]) -> str:
    return " ".join(
        filter(
            None,
            [event.title, event.description or "", " ".join(slugs), " ".join(event.tags or [])],
        )
    )


def _category_slugs(db: Session, event_id) -> list[str]:
    return list(
        db.execute(
            select(Category.slug)
            .join(EventCategory, EventCategory.category_id == Category.id)
            .where(EventCategory.event_id == event_id)
        ).scalars()
    )


def embed_event(db: Session, index: VectorIndex, event: Event) -> str:
    provider = get_embedding_provider()
    index.ensure_collection(EVENTS_COLLECTION, provider.dim)

    slugs = _category_slugs(db, event.id)
    vector = provider.embed(_event_text(db, event, slugs))
    starts = list(
        db.execute(
            select(EventOccurrence.start_at).where(EventOccurrence.event_id == event.id)
        ).scalars()
    )
    payload = {
        "event_id": str(event.id),
        "city_id": str(event.city_id),
        "category_slugs": slugs,
        "languages": list(event.languages or []),
        "occurrence_starts": [s.isoformat() for s in starts],
    }
    point_id = str(event.id)
    index.upsert(EVENTS_COLLECTION, point_id, vector, payload)

    now = datetime.now(UTC)
    db.add(
        EmbeddingJob(
            entity_type="event",
            entity_id=event.id,
            status="completed",
            embedding_model=provider.model,
            qdrant_collection=EVENTS_COLLECTION,
            qdrant_point_id=point_id,
            started_at=now,
            completed_at=now,
        )
    )
    indexed = db.execute(
        select(IndexedEntity).where(
            IndexedEntity.entity_type == "event", IndexedEntity.entity_id == event.id
        )
    ).scalar_one_or_none()
    if indexed is None:
        db.add(
            IndexedEntity(
                entity_type="event",
                entity_id=event.id,
                embedding_model=provider.model,
                qdrant_collection=EVENTS_COLLECTION,
                qdrant_point_id=point_id,
                last_embedded_at=now,
                source_updated_at=event.updated_at,
            )
        )
    else:
        indexed.last_embedded_at = now
        indexed.source_updated_at = event.updated_at
    db.flush()
    return point_id


def index_event_best_effort(db: Session, index: VectorIndex | None, event: Event) -> None:
    """Upsert an event into Qdrant right after it becomes published (ADR-074), so it's discoverable
    without waiting for the batch worker. Best-effort: Qdrant is derived/rebuildable (ADR-006), so a
    failure (e.g. Qdrant down) leaves the event un-indexed — the batch worker retries — rather than
    blocking the publish. A no-op when no index is wired (e.g. legacy callers)."""
    if index is None:
        return
    try:
        embed_event(db, index, event)
    except Exception as exc:  # noqa: BLE001 - indexing is best-effort
        logger.warning(
            "event_index_failed",
            extra={"extra_fields": {"event_id": str(event.id), "error": str(exc)}},
        )


def embed_published_events(db: Session, index: VectorIndex) -> int:
    events = db.execute(select(Event).where(Event.status == "published")).scalars().all()
    for event in events:
        embed_event(db, index, event)
    logger.info("events_embedded", extra={"extra_fields": {"count": len(events)}})
    return len(events)
