"""Registration, cancellation, and check-in — all keyed off an occurrence (ADR-031/023)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.logging import get_logger
from app.core.problem import ProblemException
from app.models.event import Event, EventOccurrence
from app.models.registration import EventRegistration
from app.services.capacity import is_sold_out

logger = get_logger("app.registration")


def _load_occurrence(db: Session, occurrence_id: uuid.UUID) -> tuple[EventOccurrence, Event]:
    occ = db.get(EventOccurrence, occurrence_id)
    if occ is None:
        raise ProblemException(404, "not_found", "Not Found", "Occurrence not found.")
    event = db.get(Event, occ.event_id)
    assert event is not None
    return occ, event


def _assert_visible(current_user: CurrentUser, event: Event) -> None:
    if (
        not current_user.can_access_all_cities
        and event.city_id not in current_user.allowed_city_ids
    ):
        raise ProblemException(404, "not_found", "Not Found", "Occurrence not found.")


def list_user_registrations(db: Session, user_id: uuid.UUID) -> list[dict]:
    """The current user's active registrations, with event info for the UI."""
    stmt = (
        select(
            EventRegistration.occurrence_id,
            Event.id,
            Event.slug,
            Event.title,
            EventOccurrence.start_at,
            EventRegistration.status,
            EventRegistration.attendance_status,
        )
        .join(EventOccurrence, EventOccurrence.id == EventRegistration.occurrence_id)
        .join(Event, Event.id == EventOccurrence.event_id)
        .where(EventRegistration.user_id == user_id, EventRegistration.status == "registered")
        .order_by(EventOccurrence.start_at)
    )
    return [
        {
            "occurrence_id": occ_id,
            "event_id": eid,
            "event_slug": slug,
            "event_title": title,
            "start_at": start_at,
            "status": status,
            "attendance_status": attendance,
        }
        for occ_id, eid, slug, title, start_at, status, attendance in db.execute(stmt).all()
    ]


def register_account(
    db: Session, current_user: CurrentUser, occurrence_id: uuid.UUID
) -> EventRegistration:
    occ, event = _load_occurrence(db, occurrence_id)
    _assert_visible(current_user, event)
    if occ.status != "scheduled":
        raise ProblemException(409, "occurrence_cancelled", "Conflict", "Occurrence is cancelled.")
    if event.status != "published":
        raise ProblemException(404, "not_found", "Not Found", "Occurrence not found.")

    existing = db.execute(
        select(EventRegistration).where(
            EventRegistration.occurrence_id == occurrence_id,
            EventRegistration.user_id == current_user.id,
        )
    ).scalar_one_or_none()
    if existing is not None and existing.status == "registered":
        return existing  # idempotent

    if is_sold_out(db, occ):
        raise ProblemException(409, "event_sold_out", "Conflict", "This date is sold out.")

    if existing is not None:  # re-activate a cancelled registration
        existing.status = "registered"
        existing.attendance_status = "registered"
        db.flush()
        return existing

    reg = EventRegistration(
        occurrence_id=occurrence_id,
        user_id=current_user.id,
        email=current_user.email,
        holder_name=current_user.display_name,
        status="registered",
        attendance_status="registered",
    )
    db.add(reg)
    db.flush()
    logger.info(
        "occurrence_registered",
        extra={
            "extra_fields": {
                "occurrence_id": str(occurrence_id),
                "user_id": str(current_user.id),
                "registration_id": str(reg.id),
            }
        },
    )
    return reg


def cancel_registration(
    db: Session, current_user: CurrentUser, occurrence_id: uuid.UUID
) -> EventRegistration:
    reg = db.execute(
        select(EventRegistration).where(
            EventRegistration.occurrence_id == occurrence_id,
            EventRegistration.user_id == current_user.id,
            EventRegistration.status == "registered",
        )
    ).scalar_one_or_none()
    if reg is None:
        raise ProblemException(404, "not_found", "Not Found", "No active registration.")
    reg.status = "cancelled"
    db.flush()
    logger.info(
        "registration_cancelled",
        extra={
            "extra_fields": {"occurrence_id": str(occurrence_id), "registration_id": str(reg.id)}
        },
    )
    return reg


def self_check_in(
    db: Session, current_user: CurrentUser, occurrence_id: uuid.UUID, code: str
) -> EventRegistration:
    occ, event = _load_occurrence(db, occurrence_id)
    reg = db.execute(
        select(EventRegistration).where(
            EventRegistration.occurrence_id == occurrence_id,
            EventRegistration.user_id == current_user.id,
            EventRegistration.status == "registered",
        )
    ).scalar_one_or_none()
    if reg is None:
        raise ProblemException(409, "not_registered", "Conflict", "You are not registered.")
    if not occ.checkin_code or code != occ.checkin_code:
        raise ProblemException(409, "invalid_checkin_code", "Conflict", "Invalid check-in code.")
    reg.attendance_status = "attended"
    reg.checkin_method = "qr"
    reg.checked_in_at = datetime.now(UTC)
    db.flush()
    logger.info(
        "checked_in",
        extra={
            "extra_fields": {
                "occurrence_id": str(occurrence_id),
                "registration_id": str(reg.id),
                "method": "qr",
            }
        },
    )
    return reg
