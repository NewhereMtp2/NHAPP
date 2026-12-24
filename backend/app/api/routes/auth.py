"""Auth endpoints: stub dev login (stub mode only), /auth/sync (provisioning) and /me."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import MFA_ROLES, CurrentUser, _aggregate_roles, get_current_user
from app.core.analytics import track
from app.core.config import get_settings
from app.core.errors import problem
from app.db.session import get_db
from app.models.user import User
from app.providers.auth import StubAuthProvider, TokenError, get_auth_provider
from app.schemas.auth import (
    DevLoginRequest,
    MeResponse,
    PendingLegal,
    SyncRequest,
    TokenResponse,
)
from app.services.identity import provision_user

router = APIRouter(tags=["auth"])

_bearer = HTTPBearer(auto_error=False)


def _me_response(db: Session, user: User, claims: dict | None = None) -> MeResponse:
    from app.services.legal import pending_for

    roles, _, _ = _aggregate_roles(db, user)
    # Roles stay listed so the UI knows to ask for the second factor; the API withholds them
    # until the session is aal2 (deps.get_current_user, ADR-111).
    mfa_required = (
        get_settings().admin_mfa_required
        and bool(roles & MFA_ROLES)
        and (claims or {}).get("aal") != "aal2"
    )
    return MeResponse(
        id=user.id,
        email=user.email,
        display_name=user.display_name,
        avatar_url=user.avatar_url,
        city_id=user.city_id,
        locale=user.locale,
        roles=sorted(roles),
        mfa_required=mfa_required,
        pending_legal=[
            PendingLegal(
                id=d.id,
                kind=d.kind,
                version=d.version,
                title=d.title,
                url=d.url,
                summary=d.summary,
            )
            for d in pending_for(db, user)
        ],
    )


@router.post("/dev/login", response_model=TokenResponse)
def dev_login(body: DevLoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    """Issue a locally-signed JWT for a seeded user. Disabled outside stub mode.

    Real auth is self-hosted GoTrue (email+password / magic link, ADR-039); this exists
    only so RBAC and city-scoping can be exercised locally and offline in tests.
    """
    settings = get_settings()
    if not settings.is_stub:
        raise problem("not_found")

    user = db.execute(select(User).where(User.email == body.email)).scalar_one_or_none()
    if user is None or user.status != "active":
        raise problem("unauthorized", "Unknown account.")

    provider = StubAuthProvider(settings.jwt_secret)
    token = provider.issue_token(user.auth_user_id, user.email)
    track("dev_login", {"user_id": str(user.id)})
    return TokenResponse(access_token=token)


@router.post("/auth/sync", response_model=MeResponse)
def auth_sync(
    body: SyncRequest | None = None,
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> MeResponse:
    """Provision/refresh the local user from a verified identity token (ADR-039).

    Called by the frontend right after a GoTrue login: GoTrue owns auth.users, FastAPI
    creates the matching public.users row (+ profile + notification prefs). Idempotent.
    Exempt from the subscription gate (account bootstrap).
    """
    if credentials is None or not credentials.credentials:
        raise problem("unauthorized", "Missing bearer token.")
    try:
        claims = get_auth_provider().verify_token(credentials.credentials)
    except TokenError:
        raise problem("invalid_token", "Invalid token.") from None

    user = provision_user(db, claims, body)
    track("auth_synced", {"user_id": str(user.id)})
    return _me_response(db, user, claims)


@router.get("/me", response_model=MeResponse)
def me(
    current_user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)
) -> MeResponse:
    from app.services.legal import pending_for

    user = db.get(User, current_user.id)
    pending = pending_for(db, user) if user is not None else []
    return MeResponse(
        id=current_user.id,
        email=current_user.email,
        display_name=current_user.display_name,
        avatar_url=current_user.avatar_url,
        city_id=current_user.city_id,
        locale=current_user.locale,
        roles=sorted(current_user.roles),
        mfa_required=current_user.mfa_pending,
        pending_legal=[
            PendingLegal(
                id=d.id,
                kind=d.kind,
                version=d.version,
                title=d.title,
                url=d.url,
                summary=d.summary,
            )
            for d in pending
        ],
    )
