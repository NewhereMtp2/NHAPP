"""Free registration, cancellation, check-in, and the member's admissions list.

Participant-first (ADR-024): a free registration IS an `event_participants` row (access='free').
Paid admissions are created on payment (see services/tickets.py). Check-in just flips the
attendance on the existing participant — no separate sync step. All keyed off an occurrence.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.errors import problem
from app.core.logging import get_logger
from app.models.event import Event, EventOccurrence
from app.models.participant import EventParticipant
from app.models.user import User
from app.services.capacity import is_sold_out
from app.services.events import assert_registerable
from app.services.partner_visibility import partner_hidden

logger = get_logger("app.registration")


def _load_occurrence(db: Session, occurrence_id: uuid.UUID) -> tuple[EventOccurrence, Event]:
    occ = db.get(EventOccurrence, occurrence_id)
    if occ is None:
        raise problem("occurrence_not_found")
    event = db.get(Event, occ.event_id)
    assert event is not None
    return occ, event


def _assert_visible(current_user: CurrentUser, event: Event) -> None:
    if (
        not current_user.can_access_all_cities
        and event.city_id not in current_user.allowed_city_ids
    ):
        raise problem("occurrence_not_found")


def list_user_registrations(db: Session, user_id: uuid.UUID) -> list[dict]:
    """The current user's active admissions (free + paid), with event info for the UI."""
    stmt = (
        select(
            EventParticipant.occurrence_id,
            Event.id.label("event_id"),
            Event.slug.label("event_slug"),
            Event.title.label("event_title"),
            EventOccurrence.start_at,
            EventParticipant.status,
            EventParticipant.attendance_status,
            EventParticipant.access,
            EventParticipant.is_matchable,
            EventParticipant.event_rating,
            EventParticipant.event_rating_comment,
        )
        .join(EventOccurrence, EventOccurrence.id == EventParticipant.occurrence_id)
        .join(Event, Event.id == EventOccurrence.event_id)
        .where(EventParticipant.user_id == user_id, EventParticipant.status == "registered")
        .order_by(EventOccurrence.start_at)
    )
    return [dict(row) for row in db.execute(stmt).mappings().all()]


def register_account(
    db: Session,
    current_user: CurrentUser,
    occurrence_id: uuid.UUID,
    *,
    match_opt_in: bool | None = None,
) -> EventParticipant:
    occ, event = _load_occurrence(db, occurrence_id)
    _assert_visible(current_user, event)
    if occ.status != "scheduled":
        raise problem("occurrence_cancelled")
    if event.status != "published" or partner_hidden(db, event.partner_id):
        raise problem("event_not_published")
    assert_registerable(event)
    if not event.is_free:
        raise problem("event_not_free")  # paid events go through checkout

    existing = db.execute(
        select(EventParticipant).where(
            EventParticipant.occurrence_id == occurrence_id,
            EventParticipant.user_id == current_user.id,
        )
    ).scalar_one_or_none()
    if existing is not None and existing.status == "registered":
        if match_opt_in is not None and existing.is_matchable != match_opt_in:
            existing.is_matchable = match_opt_in  # let the user toggle their matching opt-in
            db.flush()
        return existing  # idempotent

    if is_sold_out(db, occ):
        raise problem("event_sold_out")

    if existing is not None:  # re-activate a cancelled admission
        existing.status = "registered"
        existing.attendance_status = "registered"
        if match_opt_in is not None:
            existing.is_matchable = match_opt_in
        db.flush()
        _confirm(db, existing, occ, event, current_user)
        return existing

    participant = EventParticipant(
        occurrence_id=occurrence_id,
        user_id=current_user.id,
        email=current_user.email,
        display_name=current_user.display_name,
        access="free",
        is_matchable=bool(match_opt_in),
        status="registered",
        attendance_status="registered",
    )
    db.add(participant)
    db.flush()
    _confirm(db, participant, occ, event, current_user)
    logger.info(
        "occurrence_registered",
        extra={
            "extra_fields": {
                "occurrence_id": str(occurrence_id),
                "user_id": str(current_user.id),
                "participant_id": str(participant.id),
            }
        },
    )
    return participant


def _confirm(
    db: Session,
    participant: EventParticipant,
    occ: EventOccurrence,
    event: Event,
    current_user: CurrentUser,
) -> None:
    """A member's free registration gets the same confirmation as a ticket (QR, code, recap)
    and the organiser is alerted (ADR-101). It used to send nothing."""
    from app.services.event_emails import confirm_registration

    user = db.get(User, current_user.id)
    if user is not None and user.locale:
        participant.locale = user.locale
    confirm_registration(db, participant, occ, event)


def cancel_registration(
    db: Session, current_user: CurrentUser, occurrence_id: uuid.UUID
) -> EventParticipant:
    participant = db.execute(
        select(EventParticipant).where(
            EventParticipant.occurrence_id == occurrence_id,
            EventParticipant.user_id == current_user.id,
            EventParticipant.status == "registered",
            EventParticipant.access == "free",  # paid admissions are refunded, not self-cancelled
        )
    ).scalar_one_or_none()
    if participant is None:
        raise problem("registration_not_found", "No active registration.")
    participant.status = "cancelled"
    db.flush()
    logger.info(
        "registration_cancelled",
        extra={
            "extra_fields": {
                "occurrence_id": str(occurrence_id),
                "participant_id": str(participant.id),
            }
        },
    )
    return participant


def self_check_in(
    db: Session, current_user: CurrentUser, occurrence_id: uuid.UUID, code: str
) -> EventParticipant:
    occ, _event = _load_occurrence(db, occurrence_id)
    participant = db.execute(
        select(EventParticipant).where(
            EventParticipant.occurrence_id == occurrence_id,
            EventParticipant.user_id == current_user.id,
            EventParticipant.status == "registered",
        )
    ).scalar_one_or_none()
    if participant is None:
        raise problem("not_registered")
    if not occ.checkin_code or code != occ.checkin_code:
        raise problem("invalid_checkin_code")
    participant.attendance_status = "attended"
    participant.checkin_method = "qr"
    participant.checked_in_at = datetime.now(UTC)
    db.flush()
    logger.info(
        "checked_in",
        extra={
            "extra_fields": {
                "occurrence_id": str(occurrence_id),
                "participant_id": str(participant.id),
                "method": "qr",
            }
        },
    )
    return participant
