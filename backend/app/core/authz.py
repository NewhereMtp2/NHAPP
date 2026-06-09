"""Authorization helpers — deny-by-default RBAC + mandatory tenant scoping (ADR-013/014).

`require_roles(...)` is a FastAPI dependency factory; `filter_by_city(...)` is the single
helper every city-scoped query must go through so no city ever leaks another's data.
"""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from fastapi import Depends
from sqlalchemy.sql import Select

from app.api.deps import CurrentUser, get_current_user
from app.core.problem import ProblemException


def require_roles(*allowed: str) -> Callable[..., CurrentUser]:
    """Dependency that allows only users holding at least one of `allowed` roles."""

    def _dep(current_user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if not current_user.has_role(*allowed):
            raise ProblemException(
                403, "forbidden", "Forbidden", "You do not have access to this resource."
            )
        return current_user

    return _dep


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


def assert_same_city(current_user: CurrentUser, city_id) -> None:
    """Guard a write/read against a specific row's city_id."""
    if current_user.can_access_all_cities:
        return
    if city_id not in current_user.allowed_city_ids:
        raise ProblemException(403, "forbidden", "Forbidden", "Resource belongs to another city.")
