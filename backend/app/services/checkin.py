"""Check-in: per-occurrence QR (self check-in) + organizer/admin manual attendance (ADR-023).

Manual attendance and the manage view are restricted to the **event owner** (a member of the
event's partner org) or a NewHere admin (city-scoped). The QR encodes a deep link that an
attendee opens to self-check-in via POST /occurrences/{id}/check-in.
"""

from __future__ import annotations

import base64
import uuid
from datetime import UTC, datetime
from io import BytesIO

import qrcode
import qrcode.image.svg
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.config import get_settings
from app.core.errors import problem
from app.core.logging import get_logger
from app.models.event import Event, EventOccurrence
from app.models.participant import EventParticipant
from app.models.user import User
from app.services.partner import managed_partner_ids

logger = get_logger("app.checkin")
_ADMIN_ROLES = ("admin", "super_admin")


def _qr_data_url(data: str) -> str:
    img = qrcode.make(data, image_factory=qrcode.image.svg.SvgPathImage)
    buf = BytesIO()
    img.save(buf)
    return "data:image/svg+xml;base64," + base64.b64encode(buf.getvalue()).decode()


def _load(db: Session, occurrence_id: uuid.UUID) -> tuple[EventOccurrence, Event]:
    occ = db.get(EventOccurrence, occurrence_id)
    if occ is None:
        raise problem("occurrence_not_found")
    event = db.get(Event, occ.event_id)
    assert event is not None
    return occ, event


def assert_can_manage(db: Session, current_user: CurrentUser, event: Event) -> None:
    """Owner (partner member) or NewHere admin (city-scoped) only."""
    # A scraped event is not run by NewHere (ADR-036): there is no admission to manage, no
    # attendance to mark, no match to trigger. This is the admin/partner-side counterpart to the
    # member guard, so no one can admit people to an event NewHere doesn't run.
    from app.services.events import assert_registerable

    assert_registerable(event)
    if current_user.has_role(*_ADMIN_ROLES):
        if (
            not current_user.can_access_all_cities
            and event.city_id not in current_user.allowed_city_ids
        ):
            raise problem("forbidden", "Another city's event.")
        return
    if (
        current_user.has_role("partner_admin", "partner_member")
        and event.partner_id is not None
        and event.partner_id in managed_partner_ids(db, current_user.id)
    ):
        return
    raise problem("forbidden", "You cannot manage this occurrence.")


def manage_view(db: Session, current_user: CurrentUser, occurrence_id: uuid.UUID) -> dict:
    occ, event = _load(db, occurrence_id)
    assert_can_manage(db, current_user, event)

    attendees = list(
        db.execute(
            select(EventParticipant)
            .where(
                EventParticipant.occurrence_id == occurrence_id,
                EventParticipant.status == "registered",
            )
            .order_by(EventParticipant.created_at)
        ).scalars()
    )
    # Batch-resolve avatars for account attendees (anonymous ones have none).
    user_ids = {p.user_id for p in attendees if p.user_id is not None}
    avatars: dict[uuid.UUID, str | None] = {}
    if user_ids:
        avatars = dict(
            db.execute(select(User.id, User.avatar_url).where(User.id.in_(user_ids))).tuples().all()
        )
    checkin_url = f"{get_settings().app_url}/checkin?occ={occ.id}&code={occ.checkin_code}"
    reg_count = (
        select(func.count())
        .select_from(EventParticipant)
        .where(
            EventParticipant.occurrence_id == EventOccurrence.id,
            EventParticipant.status == "registered",
        )
        .scalar_subquery()
    )
    siblings = db.execute(
        select(EventOccurrence.id, EventOccurrence.start_at, reg_count)
        .where(EventOccurrence.event_id == event.id)
        .order_by(EventOccurrence.start_at)
    ).all()
    return {
        "occurrence_id": occ.id,
        "event_title": event.title,
        "start_at": occ.start_at,
        "occurrences": [
            {"id": sid, "start_at": s_at, "registered_count": cnt} for sid, s_at, cnt in siblings
        ],
        "checkin_code": occ.checkin_code,
        "checkin_url": checkin_url,
        "qr_svg": _qr_data_url(checkin_url),
        "registered_count": len(attendees),
        "attended_count": sum(1 for p in attendees if p.attendance_status == "attended"),
        "attendees": [
            {
                "participant_id": p.id,
                "user_id": p.user_id,
                "access": p.access,
                "name": p.display_name,
                "avatar_url": avatars.get(p.user_id) if p.user_id else None,
                "email": p.email,
                "attendance_status": p.attendance_status,
                "checkin_method": p.checkin_method,
                "checked_in_at": p.checked_in_at,
            }
            for p in attendees
        ],
    }


def trigger_match_invites(db: Session, current_user: CurrentUser, occurrence_id: uuid.UUID) -> int:
    """Organizer/admin emails scoped match-only magic links to the occurrence's anonymous,
    matchable attendees (ADR-024). Ownership-enforced like the rest of the manage surface."""
    _occ, event = _load(db, occurrence_id)
    assert_can_manage(db, current_user, event)
    from app.services.matching import send_match_prompts

    return send_match_prompts(db, occurrence_id)


def mark_attendance(
    db: Session,
    current_user: CurrentUser,
    occurrence_id: uuid.UUID,
    participant_id: uuid.UUID,
    status: str,
) -> EventParticipant:
    if status not in ("attended", "no_show"):
        raise problem("invalid_status", "Bad status.")
    _occ, event = _load(db, occurrence_id)
    assert_can_manage(db, current_user, event)
    participant = db.get(EventParticipant, participant_id)
    if participant is None or participant.occurrence_id != occurrence_id:
        raise problem("registration_not_found", "Attendee not found.")
    participant.attendance_status = status
    participant.checkin_method = "manual"
    participant.checked_in_at = datetime.now(UTC) if status == "attended" else None
    db.flush()
    logger.info(
        "attendance_marked",
        extra={
            "extra_fields": {
                "occurrence_id": str(occurrence_id),
                "participant_id": str(participant_id),
                "status": status,
                "by_user_id": str(current_user.id),
            }
        },
    )
    return participant
