"""Occurrence-scoped actions: register, cancel, self check-in, admin attendance."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, get_current_user
from app.core.analytics import track
from app.core.authz import require_roles
from app.db.session import get_db
from app.schemas.registration import (
    AttendanceRequest,
    CheckInRequest,
    MyRegistration,
    RegistrationResponse,
)
from app.services.registration import (
    admin_mark_attendance,
    cancel_registration,
    list_user_registrations,
    register_account,
    self_check_in,
)

router = APIRouter(tags=["occurrences"])

_EDITOR_ROLES = ("admin", "super_admin", "partner_admin", "partner_member")


@router.get("/me/registrations", response_model=list[MyRegistration])
def my_registrations(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[MyRegistration]:
    return [MyRegistration(**r) for r in list_user_registrations(db, current_user.id)]


@router.post("/occurrences/{occurrence_id}/register", response_model=RegistrationResponse)
def register(
    occurrence_id: uuid.UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RegistrationResponse:
    reg = register_account(db, current_user, occurrence_id)
    track("occurrence_registered", {"occurrence_id": str(occurrence_id)})
    return RegistrationResponse.model_validate(reg, from_attributes=True)


@router.post(
    "/occurrences/{occurrence_id}/cancel-registration", response_model=RegistrationResponse
)
def cancel(
    occurrence_id: uuid.UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RegistrationResponse:
    reg = cancel_registration(db, current_user, occurrence_id)
    return RegistrationResponse.model_validate(reg, from_attributes=True)


@router.post("/occurrences/{occurrence_id}/check-in", response_model=RegistrationResponse)
def check_in(
    occurrence_id: uuid.UUID,
    body: CheckInRequest,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RegistrationResponse:
    reg = self_check_in(db, current_user, occurrence_id, body.checkin_code)
    track("occurrence_checked_in", {"occurrence_id": str(occurrence_id), "method": "qr"})
    return RegistrationResponse.model_validate(reg, from_attributes=True)


@router.post("/admin/occurrences/{occurrence_id}/attendance", response_model=RegistrationResponse)
def mark_attendance(
    occurrence_id: uuid.UUID,
    body: AttendanceRequest,
    current_user: CurrentUser = Depends(require_roles(*_EDITOR_ROLES)),
    db: Session = Depends(get_db),
) -> RegistrationResponse:
    reg = admin_mark_attendance(db, current_user, occurrence_id, body.registration_id, body.status)
    return RegistrationResponse.model_validate(reg, from_attributes=True)
