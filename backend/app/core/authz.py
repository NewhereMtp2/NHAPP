"""Authorization helpers — deny-by-default RBAC + mandatory tenant scoping (ADR-013/014).

`require_roles(...)` is a FastAPI dependency factory; `filter_by_city(...)` is the single
helper every city-scoped query must go through so no city ever leaks another's data.
"""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from fastapi import Depends
from sqlalchemy.orm import Session
from sqlalchemy.sql import Select

from app.api.deps import CurrentUser, get_current_user
from app.core.errors import problem
from app.db.session import get_db

# Staff/partner roles bypass the subscription gate (they are not subscribers).
_GATE_BYPASS_ROLES = ("admin", "super_admin", "partner_admin", "partner_member")


def is_staff_or_partner(current_user: CurrentUser) -> bool:
    """Staff/partner accounts are not subscribers; tier rules (ADR-016/090) don't apply."""
    return current_user.has_role(*_GATE_BYPASS_ROLES)


def require_roles(*allowed: str) -> Callable[..., CurrentUser]:
    """Dependency that allows only users holding at least one of `allowed` roles."""

    def _dep(current_user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if not current_user.has_role(*allowed):
            raise problem("forbidden")
        return current_user

    return _dep


def require_subscription(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CurrentUser:
    """Access gate (ADR-016): app endpoints need an active subscription.

    Attached to all gated routers; exempt surfaces (auth, billing, account, health,
    /public/*) simply don't depend on it. Staff/partner roles bypass the gate.
    """
    from app.core.config import get_settings
    from app.services.subscriptions import has_active_subscription

    # Beta free tier (ADR-090): the "Gratuite" plan is implicit — any signed-in member passes.
    if get_settings().free_tier_enabled:
        return current_user
    if current_user.has_role(*_GATE_BYPASS_ROLES):
        return current_user
    if not has_active_subscription(db, current_user.id):
        raise problem(
            "subscription_required", "An active subscription is required to access this resource."
        )
    return current_user


def filter_by_city(stmt: Select, model: Any, current_user: CurrentUser) -> Select:
    """Restrict a SELECT to the cities the current user may see.

    super_admin / global staff see all cities; scoped admins and regular users are
    restricted to their allowed cities. A user with no accessible city sees nothing.
    """
    if current_user.can_access_all_cities:
        return stmt
    allowed = current_user.allowed_city_ids
    if not allowed:
        # Deny-by-default: a city-less, non-global user matches no rows.
        return stmt.where(model.city_id.is_(None)).where(model.city_id.isnot(None))
    return stmt.where(model.city_id.in_(allowed))


def assert_can_set_privileged(current_user: CurrentUser) -> None:
    """Guard privileged first-party fields (e.g. `is_featured`, ADR-048): only platform staff
    (admin/super_admin) may set them. Partner users are rejected — they author content but can't
    grant themselves platform-level prominence."""
    if not current_user.has_role("admin", "super_admin"):
        raise problem("forbidden", "Only platform staff can set this field.")


def assert_same_city(current_user: CurrentUser, city_id) -> None:
    """Guard a write/read against a specific row's city_id."""
    if current_user.can_access_all_cities:
        return
    if city_id not in current_user.allowed_city_ids:
        raise problem("forbidden", "Resource belongs to another city.")
