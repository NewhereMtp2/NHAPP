"""Profile endpoints (ADR-019/022/030): categories, interests, spoken_languages, locale."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, get_current_user
from app.core.analytics import track
from app.db.session import get_db
from app.models.user import User
from app.schemas.profile import ProfileResponse, ProfileUpdate, PublicUserProfile
from app.services.profile import build_response, public_profile, update_profile

router = APIRouter(tags=["profile"])


def _load_user(db: Session, current_user: CurrentUser) -> User:
    return db.execute(select(User).where(User.id == current_user.id)).scalar_one()


@router.get("/profile", response_model=ProfileResponse)
def get_profile(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProfileResponse:
    return build_response(db, _load_user(db, current_user))


@router.patch("/profile", response_model=ProfileResponse)
def patch_profile(
    body: ProfileUpdate,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProfileResponse:
    result = update_profile(db, _load_user(db, current_user), body)
    track("profile_updated", {"user_id": str(current_user.id)})
    return result


@router.get("/users/{user_id}", response_model=PublicUserProfile)
def get_public_user(
    user_id: uuid.UUID,
    _: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PublicUserProfile:
    """Public show-page view of a member (ADR-024), linked from people lists."""
    return public_profile(db, user_id)
