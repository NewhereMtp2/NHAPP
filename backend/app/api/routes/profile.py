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
from app.schemas.participant import MatchingProfile
from app.schemas.profile import (
    DistrictSector,
    OnboardingAnswer,
    OnboardingState,
    ProfileResponse,
    ProfileUpdate,
    PublicUserProfile,
)
from app.services import onboarding
from app.services.profile import _ensure_profile, build_response, public_profile, update_profile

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


@router.get("/profile/onboarding", response_model=OnboardingState)
def get_onboarding(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OnboardingState:
    """The 5-question arrival referential state (ADR-091): drives A1 resume, the progress bar and
    the "il vous reste n questions" banner. Shared by both entry doors."""
    return OnboardingState(**onboarding.state(_ensure_profile(db, current_user.id)))


@router.put("/profile/onboarding/{key}", response_model=OnboardingState)
def put_onboarding_answer(
    key: str,
    body: OnboardingAnswer,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OnboardingState:
    """Save one answer immediately (or skip `districts`), with its source (ADR-091)."""
    user = _load_user(db, current_user)
    profile = _ensure_profile(db, user.id)
    result = onboarding.answer(
        profile,
        user,
        key,
        body.value,
        skipped=body.skipped,
        source=body.source,
        other_text=body.other_text,
    )
    db.flush()
    return OnboardingState(**result)


@router.get("/profile/matching", response_model=MatchingProfile)
def get_matching_profile(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MatchingProfile:
    """The B-5 matching form, prefilled with what is already known (ADR-095)."""
    from app.services.matching import matching_profile

    return MatchingProfile(**matching_profile(db, current_user.id))


@router.get("/profile/districts", response_model=list[DistrictSector])
def list_districts(_: CurrentUser = Depends(get_current_user)) -> list[DistrictSector]:
    """Q3 vocabulary: Montpellier districts by sector + Métropole communes (ADR-091)."""
    return [DistrictSector(sector=s, districts=list(d)) for s, d in onboarding.DISTRICT_SECTORS]


@router.get("/users/{user_id}", response_model=PublicUserProfile)
def get_public_user(
    user_id: uuid.UUID,
    _: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PublicUserProfile:
    """Public show-page view of a member (ADR-024), linked from people lists."""
    return public_profile(db, user_id)
