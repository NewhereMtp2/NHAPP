"""Request dependencies: DB session and the authenticated current user.

RBAC is deny-by-default and enforced server-side (ADR-014). The current user aggregates
platform roles (user_roles) and organization roles (organization_members).
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass, field

from fastapi import Depends, Header, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import problem
from app.db.session import get_db
from app.models.organization import OrganizationMember
from app.models.user import User, UserRole
from app.providers.auth import TokenError, get_auth_provider

_bearer = HTTPBearer(auto_error=False)


def require_internal(
    x_internal_key: str | None = Header(default=None, alias="X-Internal-Key"),
) -> None:
    """Guard for machine-to-machine internal endpoints (ADR-036 ingestion, workers)."""
    if not x_internal_key or x_internal_key != get_settings().internal_api_key:
        raise problem("unauthorized", "Invalid internal key.")


@dataclass
class CurrentUser:
    id: uuid.UUID
    auth_user_id: uuid.UUID
    email: str
    display_name: str
    city_id: uuid.UUID | None
    locale: str
    avatar_url: str | None = None
    roles: set[str] = field(default_factory=set)
    # Admin roles held but withheld because the session has not passed two-factor (ADR-111).
    mfa_pending: bool = False
    # Platform staff scoping: a role row with city_id=None grants all cities.
    _staff_city_ids: set[uuid.UUID] = field(default_factory=set)
    _has_global_staff: bool = False

    @property
    def is_authenticated(self) -> bool:
        return True

    @property
    def can_access_all_cities(self) -> bool:
        return "super_admin" in self.roles or self._has_global_staff

    @property
    def allowed_city_ids(self) -> set[uuid.UUID]:
        """Cities this user may read/write. Empty only for a user with no home city."""
        cities = set(self._staff_city_ids)
        if self.city_id is not None:
            cities.add(self.city_id)
        return cities

    def has_role(self, *roles: str) -> bool:
        return bool(self.roles.intersection(roles))


MFA_ROLES = frozenset({"admin", "super_admin"})


def _aggregate_roles(
    db: Session, user: User, withhold: frozenset[str] = frozenset()
) -> tuple[set[str], set[uuid.UUID], bool]:
    roles: set[str] = {"user"}
    staff_city_ids: set[uuid.UUID] = set()
    has_global_staff = False

    for row in db.execute(select(UserRole).where(UserRole.user_id == user.id)).scalars():
        if row.role in withhold:
            continue
        roles.add(row.role)
        if row.city_id is None:
            has_global_staff = True
        else:
            staff_city_ids.add(row.city_id)

    org_roles = db.execute(
        select(OrganizationMember.role).where(OrganizationMember.user_id == user.id)
    ).scalars()
    roles.update(org_roles)

    return roles, staff_city_ids, has_global_staff


def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> CurrentUser:
    if credentials is None or not credentials.credentials:
        raise problem("unauthorized", "Missing bearer token.")

    try:
        claims = get_auth_provider().verify_token(credentials.credentials)
    except TokenError:
        raise problem("invalid_token", "Invalid token.") from None

    try:
        auth_user_id = uuid.UUID(str(claims.get("sub")))
    except (ValueError, TypeError):
        raise problem("invalid_token", "Invalid subject.") from None

    user = db.execute(select(User).where(User.auth_user_id == auth_user_id)).scalar_one_or_none()
    if user is None:
        raise problem("unauthorized", "Unknown account.")
    if user.status == "suspended":  # moderation (ADR-079) — say so, don't play dumb
        raise problem("account_suspended")
    if user.status != "active":  # anonymized after a GDPR deletion (ADR-015)
        raise problem("account_closed")

    withhold: frozenset[str] = frozenset()
    mfa_pending = False
    if get_settings().admin_mfa_required and claims.get("aal") != "aal2":
        held = set(
            db.execute(
                select(UserRole.role).where(
                    UserRole.user_id == user.id, UserRole.role.in_(MFA_ROLES)
                )
            ).scalars()
        )
        if held:
            withhold, mfa_pending = MFA_ROLES, True
    roles, staff_city_ids, has_global_staff = _aggregate_roles(db, user, withhold)
    current = CurrentUser(
        id=user.id,
        auth_user_id=user.auth_user_id,
        email=user.email,
        display_name=user.display_name,
        city_id=user.city_id,
        locale=user.locale,
        avatar_url=user.avatar_url,
        roles=roles,
        _staff_city_ids=staff_city_ids,
        _has_global_staff=has_global_staff,
        mfa_pending=mfa_pending,
    )
    request.state.current_user = current
    return current
