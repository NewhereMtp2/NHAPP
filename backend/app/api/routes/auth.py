"""Auth endpoints: stub dev login (stub mode only) and /me."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, get_current_user
from app.core.analytics import track
from app.core.config import get_settings
from app.core.problem import ProblemException
from app.db.session import get_db
from app.models.user import User
from app.providers.auth import StubAuthProvider
from app.schemas.auth import DevLoginRequest, MeResponse, TokenResponse

router = APIRouter(tags=["auth"])


@router.post("/dev/login", response_model=TokenResponse)
def dev_login(body: DevLoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    """Issue a locally-signed JWT for a seeded user. Disabled outside stub mode.

    Real auth is Supabase (email+password / magic link); this exists only so RBAC and
    city-scoping can be exercised locally without Supabase.
    """
    settings = get_settings()
    if not settings.is_stub:
        raise ProblemException(404, "not_found", "Not Found")

    user = db.execute(select(User).where(User.email == body.email)).scalar_one_or_none()
    if user is None or user.status != "active":
        raise ProblemException(401, "unauthorized", "Unauthorized", "Unknown account.")

    provider = StubAuthProvider(settings.jwt_secret)
    token = provider.issue_token(user.auth_user_id, user.email)
    track("dev_login", {"user_id": str(user.id)})
    return TokenResponse(access_token=token)


@router.get("/me", response_model=MeResponse)
def me(current_user: CurrentUser = Depends(get_current_user)) -> MeResponse:
    return MeResponse(
        id=current_user.id,
        email=current_user.email,
        display_name=current_user.display_name,
        city_id=current_user.city_id,
        locale=current_user.locale,
        roles=sorted(current_user.roles),
    )
