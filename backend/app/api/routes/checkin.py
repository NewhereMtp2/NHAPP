"""Organizer/admin check-in surface (ADR-023): per-occurrence QR + attendee list + manual
attendance. Role-guarded (editor) and ownership-enforced in the service; not subscription-gated."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.analytics import track
from app.core.authz import require_roles
from app.db.session import get_db
from app.schemas.checkin import AttendanceMark, ManageOccurrence
from app.schemas.participant import MatchInvitesResponse
from app.schemas.registration import RegistrationResponse
from app.services.checkin import manage_view, mark_attendance, trigger_match_invites

router = APIRouter(tags=["checkin"])

_EDITOR_ROLES = ("admin", "super_admin", "partner_admin", "partner_member")


@router.get("/occurrences/{occurrence_id}/manage", response_model=ManageOccurrence)
def occurrence_manage(
    occurrence_id: uuid.UUID,
    current_user: CurrentUser = Depends(require_roles(*_EDITOR_ROLES)),
    db: Session = Depends(get_db),
) -> ManageOccurrence:
    return ManageOccurrence(**manage_view(db, current_user, occurrence_id))


@router.post("/occurrences/{occurrence_id}/attendance", response_model=RegistrationResponse)
def mark(
    occurrence_id: uuid.UUID,
    body: AttendanceMark,
    current_user: CurrentUser = Depends(require_roles(*_EDITOR_ROLES)),
    db: Session = Depends(get_db),
) -> RegistrationResponse:
    participant = mark_attendance(db, current_user, occurrence_id, body.participant_id, body.status)
    track("attendance_marked", {"occurrence_id": str(occurrence_id), "status": body.status})
    return RegistrationResponse.model_validate(participant, from_attributes=True)


@router.post("/occurrences/{occurrence_id}/match-invites", response_model=MatchInvitesResponse)
def match_invites(
    occurrence_id: uuid.UUID,
    current_user: CurrentUser = Depends(require_roles(*_EDITOR_ROLES)),
    db: Session = Depends(get_db),
) -> MatchInvitesResponse:
    sent = trigger_match_invites(db, current_user, occurrence_id)
    track("match_invites_issued", {"occurrence_id": str(occurrence_id), "sent": sent})
    return MatchInvitesResponse(sent=sent)
