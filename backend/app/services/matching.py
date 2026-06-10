"""Post-event matching foundations (ADR-024/047).

Attendance is the gate: when a registration is marked `attended`, the attendee is materialized as
an `event_participants` row (the canonical per-occurrence identity that unifies accounts and
anonymous holders). `is_matchable` carries the registration's opt-in. The post-event match list
for an occurrence shows the *other* matchable participants — and only to a caller who is themselves
a matchable participant of that occurrence (you must be in the room and opted in to see it).
"""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.errors import problem
from app.core.logging import get_logger
from app.models.participant import EventParticipant
from app.models.registration import EventRegistration

logger = get_logger("app.matching")


def _participant_name(reg: EventRegistration) -> str:
    if reg.holder_name:
        return reg.holder_name
    if reg.email:
        return reg.email.split("@")[0]
    return "Participant"


def sync_participant_on_attendance(db: Session, reg: EventRegistration) -> None:
    """Keep the participant row in sync with a registration's attendance.

    attended → upsert a participant (carrying user_id, display name, opt-in); any other status →
    remove a previously created participant. Idempotent and safe to call on every transition.
    """
    existing = db.execute(
        select(EventParticipant).where(
            EventParticipant.occurrence_id == reg.occurrence_id,
            EventParticipant.source == "registration",
            EventParticipant.source_id == reg.id,
        )
    ).scalar_one_or_none()

    if reg.attendance_status != "attended":
        if existing is not None:
            db.delete(existing)
            db.flush()
        return

    if existing is None:
        db.add(
            EventParticipant(
                occurrence_id=reg.occurrence_id,
                user_id=reg.user_id,
                display_name=_participant_name(reg),
                source="registration",
                source_id=reg.id,
                is_matchable=reg.match_opt_in,
            )
        )
    else:
        existing.user_id = reg.user_id
        existing.display_name = _participant_name(reg)
        existing.is_matchable = reg.match_opt_in
    db.flush()
    logger.info(
        "participant_synced",
        extra={
            "extra_fields": {
                "occurrence_id": str(reg.occurrence_id),
                "registration_id": str(reg.id),
                "is_matchable": reg.match_opt_in,
            }
        },
    )


def _caller_participant(
    db: Session, current_user: CurrentUser, occurrence_id: uuid.UUID
) -> EventParticipant:
    me = db.execute(
        select(EventParticipant).where(
            EventParticipant.occurrence_id == occurrence_id,
            EventParticipant.user_id == current_user.id,
        )
    ).scalar_one_or_none()
    if me is None or not me.is_matchable:
        raise problem("not_a_participant")
    return me


def list_participants(
    db: Session, current_user: CurrentUser, occurrence_id: uuid.UUID
) -> list[EventParticipant]:
    """Other matchable participants of the occurrence, for the caller (who must be one too)."""
    me = _caller_participant(db, current_user, occurrence_id)
    return list(
        db.execute(
            select(EventParticipant)
            .where(
                EventParticipant.occurrence_id == occurrence_id,
                EventParticipant.is_matchable.is_(True),
                EventParticipant.id != me.id,
            )
            .order_by(EventParticipant.created_at)
        ).scalars()
    )
