"""Notification endpoints: in-app list + preference updates (gated)."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, get_current_user
from app.db.session import get_db
from app.schemas.notification import (
    NotificationPreferenceResponse,
    NotificationPreferenceUpdate,
    NotificationResponse,
)
from app.services.notifications import (
    get_or_create_preferences,
    list_notifications,
    update_preferences,
)

router = APIRouter(tags=["notifications"])


@router.get("/notifications", response_model=list[NotificationResponse])
def get_notifications(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[NotificationResponse]:
    return [NotificationResponse.model_validate(n) for n in list_notifications(db, current_user.id)]


@router.patch("/notification-preferences", response_model=NotificationPreferenceResponse)
def patch_notification_preferences(
    body: NotificationPreferenceUpdate,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> NotificationPreferenceResponse:
    pref = update_preferences(db, current_user.id, body.model_dump(exclude_none=True))
    return NotificationPreferenceResponse.model_validate(pref)


@router.get("/notification-preferences", response_model=NotificationPreferenceResponse)
def get_notification_preferences(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> NotificationPreferenceResponse:
    return NotificationPreferenceResponse.model_validate(
        get_or_create_preferences(db, current_user.id)
    )
