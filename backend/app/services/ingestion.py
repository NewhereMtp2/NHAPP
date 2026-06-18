"""Ingestion pipeline (ADR-036/029/022): validate normalized candidates, dedup stub,
admin review, approve→event + translation stub. Source-agnostic downstream."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.authz import assert_same_city
from app.core.config import get_settings
from app.core.errors import problem
from app.core.logging import get_logger
from app.models.category import Category
from app.models.city import City
from app.models.event import Event
from app.models.job_log import JobLog
from app.models.source import ScrapedEvent, Source
from app.providers.embeddings import get_embedding_provider
from app.providers.llm import get_llm_provider
from app.providers.scraper import get_adapter
from app.providers.vectors import EVENTS_COLLECTION, VectorIndex
from app.schemas.event import EventCreate
from app.schemas.ingestion import NormalizedCandidate, RawCandidate
from app.services.events import create_event

logger = get_logger("app.ingestion")


def structure_candidate(raw: RawCandidate) -> NormalizedCandidate:
    """Turn an unstructured source item into a normalized candidate via the LLM `structure()`
    seam (ADR-054). Stub derives title/description deterministically; real mode = Mistral. Falls
    back to `raw_title` if structuring yields nothing — the candidate is never dropped here."""
    text = raw.raw_content or raw.raw_title
    fields = get_llm_provider().structure(text)
    return NormalizedCandidate(
        source_url=raw.source_url,
        raw_title=raw.raw_title,
        raw_content=raw.raw_content,
        title=(fields.get("title") or raw.raw_title).strip(),
        description=fields.get("description"),
        city_slug=raw.city_slug,
        category_slugs=raw.category_slugs,
        start_at=raw.start_at,
        venue_name=raw.venue_name,
        address=raw.address,
    )


def _candidate_text(candidate: NormalizedCandidate) -> str:
    """Mirror the event embedding text (`workers.embedding._event_text`) so identical content
    yields an identical vector (deterministic in stub; semantic in real mode)."""
    return " ".join(
        filter(
            None,
            [
                candidate.title,
                candidate.description or "",
                " ".join(candidate.category_slugs),
                " ".join(candidate.tags),
            ],
        )
    )


def _dedup(
    db: Session,
    candidate: NormalizedCandidate,
    index: VectorIndex | None = None,
) -> tuple[str, uuid.UUID | None, float | None]:
    """Flag likely duplicates for admin review (ADR-029): embedding similarity against published
    events in the same city (primary), with an exact-title fallback. Auto-merge never happens —
    a human confirms. In stub mode embeddings only catch exact-content repeats (deterministic
    hash); semantic near-dups need real BGE-M3 (`ML_MODE=real`)."""
    city = db.execute(select(City).where(City.slug == candidate.city_slug)).scalar_one_or_none()
    if city is None:
        return "unique", None, None

    # Primary: embedding cosine similarity over the city's published events (ADR-029). Best-effort:
    # Qdrant is a derived, rebuildable index (ADR-006), so if it's unavailable we log and fall back
    # to the exact-title match below rather than failing the whole ingestion run.
    text = _candidate_text(candidate)
    if index is not None and text.strip():
        try:
            vector = get_embedding_provider().embed(text)
            hits = index.search(EVENTS_COLLECTION, vector, city_id=city.id, limit=3)
            threshold = get_settings().dedup_similarity_threshold
            if hits and hits[0].score >= threshold:
                top = hits[0]
                event_id = uuid.UUID(str(top.payload.get("event_id", top.point_id)))
                return "duplicate_suggested", event_id, round(float(top.score), 4)
        except Exception as exc:  # noqa: BLE001 - dedup is best-effort; title fallback still runs
            logger.warning(
                "dedup_embedding_unavailable", extra={"extra_fields": {"error": str(exc)}}
            )

    # Fallback: exact title match in the city (cheap; also covers the no-index path).
    existing = db.execute(
        select(Event).where(
            Event.city_id == city.id,
            func.lower(Event.title) == candidate.title.lower(),
        )
    ).scalar_one_or_none()
    if existing is not None:
        return "duplicate_suggested", existing.id, 1.0
    return "unique", None, None


def _seen_source_urls(db: Session, source_id: uuid.UUID | None, urls: list[str]) -> set[str]:
    """source_urls already ingested for this source (ADR-036 idempotency). Empty when the source
    is unknown (direct `/scraped-events` posts) — no stable per-source identity to dedup on."""
    if source_id is None or not urls:
        return set()
    return set(
        db.execute(
            select(ScrapedEvent.source_url).where(
                ScrapedEvent.source_id == source_id,
                ScrapedEvent.source_url.in_(urls),
            )
        ).scalars()
    )


def ingest_candidates(
    db: Session,
    source_id: uuid.UUID | None,
    candidates: list[NormalizedCandidate],
    index: VectorIndex | None = None,
) -> list[ScrapedEvent]:
    """Persist candidates into the review queue, idempotently (ADR-036): a candidate whose
    `source_url` was already ingested for this source is skipped (covers re-runs and same-batch
    repeats), so re-running a source never recreates queue rows."""
    seen = _seen_source_urls(db, source_id, [c.source_url for c in candidates if c.source_url])
    rows: list[ScrapedEvent] = []
    skipped = 0
    for candidate in candidates:
        url = candidate.source_url
        if url and url in seen:
            skipped += 1
            continue
        if url:
            seen.add(url)  # also dedups repeats within this same batch
        dup_status, dup_of, score = _dedup(db, candidate, index)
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
            "extra_fields": {
                "source_id": str(source_id) if source_id else None,
                "count": len(rows),
                "skipped": skipped,
            }
        },
    )
    return rows


def _is_due(schedule: str, last_run_at: datetime | None, now: datetime) -> bool:
    """True if a cron `schedule` ticked since the source last ran (ADR-036). Uses the most recent
    scheduled time ≤ now, so a coarse timer (e.g. daily) still fires weekly schedules correctly —
    the timer cadence only needs to be finer than the schedule's."""
    from croniter import croniter

    prev_scheduled = croniter(schedule, now).get_prev(datetime)
    if last_run_at is None:
        return True  # never run → due immediately
    if last_run_at.tzinfo is None:
        last_run_at = last_run_at.replace(tzinfo=UTC)
    return last_run_at < prev_scheduled


def run_due_sources(
    db: Session, index: VectorIndex | None = None, now: datetime | None = None
) -> list[dict]:
    """Run every active source whose cron `schedule` is due (ADR-036). Called by a deploy-managed
    systemd timer via POST /internal/sources/run-due. Per-source best-effort: one failing source
    doesn't block the others. Idempotent downstream, so a re-tick never duplicates."""
    now = now or datetime.now(UTC)
    sources = db.execute(select(Source).where(Source.is_active.is_(True))).scalars().all()
    results: list[dict] = []
    for source in sources:
        if not source.schedule or not _is_due(source.schedule, source.last_run_at, now):
            continue
        try:
            rows = run_source(db, source.id, index)
            results.append({"source_id": str(source.id), "ran": True, "ingested": len(rows)})
        except Exception as exc:  # noqa: BLE001 - one source must not abort the whole tick
            logger.warning(
                "source_run_failed",
                extra={"extra_fields": {"source_id": str(source.id), "error": str(exc)}},
            )
            results.append({"source_id": str(source.id), "ran": False, "error": str(exc)})
    logger.info("sources_run_due", extra={"extra_fields": {"ran": len(results)}})
    return results


def run_source(
    db: Session, source_id: uuid.UUID, index: VectorIndex | None = None
) -> list[ScrapedEvent]:
    """Run one source end-to-end (ADR-036): adapter.fetch → LLM categorization (ADR-019/054) →
    dedup + review queue. Triggered on demand (/internal or /admin .../run) or by the weekly
    scheduler (run_due_sources via the deploy-managed systemd timer; ADR-036)."""
    source = db.get(Source, source_id)
    if source is None:
        raise problem("source_not_found")

    run_id = str(uuid.uuid4())
    _log_job(db, "scrape", run_id, "started", source)

    candidates = get_adapter(source.adapter_key).fetch(source.config)

    # Idempotency (ADR-036): drop candidates already ingested for this source *before* the LLM step,
    # so re-runs don't re-pay Mistral on events we've already queued. The adapter's incremental
    # date window (min_date_field) already trims the past upstream; this covers the overlap.
    seen = _seen_source_urls(db, source.id, [c.source_url for c in candidates if c.source_url])
    fresh = [c for c in candidates if not (c.source_url and c.source_url in seen)]
    if len(fresh) != len(candidates):
        logger.info(
            "source_run_skipped_seen",
            extra={
                "extra_fields": {
                    "source_id": str(source.id),
                    "skipped": len(candidates) - len(fresh),
                }
            },
        )
    candidates = fresh

    # Map each candidate to the controlled taxonomy (ADR-019) via the LLM seam, unless the adapter
    # already provided categories. Allowed slugs come from the DB so the model can't invent any.
    allowed = [
        c.slug
        for c in db.execute(
            select(Category).where(Category.is_active.is_(True)).order_by(Category.sort_order)
        ).scalars()
    ]
    llm = get_llm_provider()
    for candidate in candidates:
        if not candidate.category_slugs and not candidate.tags:
            text = " ".join(filter(None, [candidate.title, candidate.description or ""]))
            result = llm.classify(text, allowed)
            candidate.category_slugs = result.get("categories", [])
            candidate.tags = result.get("tags", [])

    rows = ingest_candidates(db, source.id, candidates, index)
    source.last_run_at = datetime.now(UTC)
    _log_job(db, "scrape", run_id, "finished", source, candidates=len(rows))
    db.flush()
    logger.info(
        "source_run",
        extra={"extra_fields": {"source_id": str(source.id), "count": len(rows)}},
    )
    return rows


def _log_job(
    db: Session,
    job_type: str,
    job_id: str,
    status: str,
    source: Source,
    *,
    candidates: int | None = None,
) -> None:
    """Persist a scrape run boundary (ADR-068) so the admin activity feed can show it. Best-effort:
    a logging failure must never abort the run."""
    meta: dict[str, object] = {"source_id": str(source.id), "source_name": source.name}
    if source.city_id is not None:
        meta["city_id"] = str(source.city_id)
    if candidates is not None:
        meta["candidates"] = candidates
    db.add(JobLog(job_type=job_type, job_id=job_id, status=status, message=source.name, meta=meta))
    db.flush()


def list_sources(db: Session) -> list[tuple[Source, int, int]]:
    """Configured ingestion sources for the back-office view (ADR-036), each with its scraped-event
    counts (total + pending). Newest sources first."""
    counts = {
        sid: (int(total), int(pending or 0))
        for sid, total, pending in db.execute(
            select(
                ScrapedEvent.source_id,
                func.count(ScrapedEvent.id),
                func.sum(case((ScrapedEvent.review_status == "pending", 1), else_=0)),
            ).group_by(ScrapedEvent.source_id)
        ).all()
    }
    sources = db.execute(select(Source).order_by(Source.created_at.desc())).scalars().all()
    return [(s, *counts.get(s.id, (0, 0))) for s in sources]


def list_queue(db: Session, current_user: CurrentUser) -> list[ScrapedEvent]:
    return list(
        db.execute(
            select(ScrapedEvent)
            .where(ScrapedEvent.review_status == "pending")
            .order_by(ScrapedEvent.created_at.desc())
        ).scalars()
    )


def approve_scraped_event(
    db: Session,
    current_user: CurrentUser,
    scraped_id: uuid.UUID,
    index: VectorIndex | None = None,
) -> Event:
    scraped = db.get(ScrapedEvent, scraped_id)
    if scraped is None:
        raise problem("scraped_event_not_found")
    if scraped.review_status == "approved":
        raise problem("already_reviewed", "Already approved.")

    data = scraped.extracted_json
    city = db.execute(select(City).where(City.slug == data["city_slug"])).scalar_one_or_none()
    if city is None:
        raise problem("invalid_city")
    assert_same_city(current_user, city.id)
    if not data.get("start_at"):
        raise problem("missing_start")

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
    event.tags = data.get("tags") or []  # free-form interest tags (ADR-019)
    db.flush()

    # Reference the source's remote cover image (ADR-036): stored as an external Image (not
    # uploaded to our storage), so it shows on cards/detail like an uploaded one.
    if data.get("image_url"):
        from app.services.images import attach_image

        attach_image(
            db, current_user, "event", event.id, data["image_url"], is_cover=True, is_external=True
        )

    scraped.candidate_event_id = event.id
    scraped.review_status = "approved"
    scraped.reviewed_at = datetime.now(UTC)
    scraped.reviewed_by = current_user.id
    db.flush()
    # Translations are generated by create_event() above (ADR-022).

    # Index into Qdrant immediately so the new event is searchable/dedup-able without waiting for
    # the batch embedding worker. Best-effort: Qdrant is derived/rebuildable (ADR-006), so a
    # failure (e.g. Qdrant down) leaves the event un-indexed (no IndexedEntity row) rather than
    # blocking the approval — the worker will pick it up later.
    if index is not None:
        try:
            from app.workers.embedding import embed_event

            embed_event(db, index, event)
        except Exception as exc:  # noqa: BLE001 - indexing is best-effort
            logger.warning(
                "approve_embedding_failed",
                extra={"extra_fields": {"event_id": str(event.id), "error": str(exc)}},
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
        raise problem("scraped_event_not_found")
    scraped.review_status = "rejected"
    scraped.reviewed_at = datetime.now(UTC)
    scraped.reviewed_by = current_user.id
    db.flush()
    logger.info("scraped_event_rejected", extra={"extra_fields": {"scraped_id": str(scraped_id)}})
    return scraped
