"""Public (iframe) surface logic. Unauthenticated, anonymous only, never leaks app data
(ADR-017). Always facial price; orders/registrations carry user_id = null."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.logging import get_logger
from app.core.problem import ProblemException
from app.models.event import Event, EventOccurrence
from app.models.registration import EventRegistration
from app.schemas.public import PublicEventDetail, PublicOccurrence
from app.services.capacity import is_sold_out, seats_remaining

logger = get_logger("app.public")


def _load_published(db: Session, occurrence_id: uuid.UUID) -> tuple[EventOccurrence, Event]:
    occ = db.get(EventOccurrence, occurrence_id)
    if occ is None:
        raise ProblemException(404, "not_found", "Not Found", "Occurrence not found.")
    event = db.get(Event, occ.event_id)
    if event is None or event.status != "published":
        raise ProblemException(404, "not_found", "Not Found", "Occurrence not found.")
    return occ, event


def public_event_detail(db: Session, slug: str) -> PublicEventDetail:
    event = db.execute(
        select(Event).where(Event.slug == slug, Event.status == "published")
    ).scalar_one_or_none()
    if event is None:
        raise ProblemException(404, "not_found", "Not Found", "Event not found.")
    occs = db.execute(
        select(EventOccurrence)
        .where(
            EventOccurrence.event_id == event.id,
            EventOccurrence.start_at >= datetime.now(UTC),
            EventOccurrence.status == "scheduled",
        )
        .order_by(EventOccurrence.start_at)
    ).scalars()
    return PublicEventDetail(
        slug=event.slug,
        title=event.title,
        description=event.description,
        venue_name=event.venue_name,
        address=event.address,
        is_free=event.is_free,
        price_cents=event.price_cents,
        currency=event.currency,
        occurrences=[
            PublicOccurrence(
                id=o.id,
                start_at=o.start_at,
                end_at=o.end_at,
                seats_remaining=seats_remaining(db, o),
                is_sold_out=is_sold_out(db, o),
            )
            for o in occs
        ],
    )


def anonymous_register(
    db: Session, occurrence_id: uuid.UUID, name: str, email: str, match_opt_in: bool
) -> EventRegistration:
    occ, event = _load_published(db, occurrence_id)
    if occ.status != "scheduled":
        raise ProblemException(409, "occurrence_cancelled", "Conflict", "Occurrence is cancelled.")
    if not event.is_free:
        raise ProblemException(
            422, "event_not_free", "Unprocessable Entity", "Paid event; use checkout."
        )

    existing = db.execute(
        select(EventRegistration).where(
            EventRegistration.occurrence_id == occurrence_id,
            EventRegistration.email == email,
        )
    ).scalar_one_or_none()
    if existing is not None:
        return existing  # idempotent on (occurrence, email)

    if is_sold_out(db, occ):
        raise ProblemException(409, "event_sold_out", "Conflict", "This date is sold out.")

    reg = EventRegistration(
        occurrence_id=occurrence_id,
        user_id=None,  # anonymous (ADR-017)
        holder_name=name,
        email=email,
        match_opt_in=match_opt_in,
        status="registered",
        attendance_status="registered",
    )
    db.add(reg)
    db.flush()
    logger.info(
        "anonymous_registered",
        extra={
            "extra_fields": {
                "occurrence_id": str(occurrence_id),
                "registration_id": str(reg.id),
                "match_opt_in": match_opt_in,
            }
        },
    )
    return reg
