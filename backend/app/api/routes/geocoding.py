"""Address autocomplete proxy (ADR-065). Editor-only; the browser never calls the third party."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from app.api.deps import CurrentUser
from app.core.authz import require_roles
from app.providers.geocoding import get_geocoding_provider
from app.schemas.geocoding import GeocodeResult

router = APIRouter(tags=["geocoding"])

_EDITOR_ROLES = ("admin", "super_admin", "partner_admin", "partner_member")


@router.get("/geocode", response_model=list[GeocodeResult])
def geocode(
    q: str = Query(default=""),
    limit: int = Query(default=5, ge=1, le=10),
    current_user: CurrentUser = Depends(require_roles(*_EDITOR_ROLES)),
) -> list[GeocodeResult]:
    if len(q.strip()) < 3:
        return []  # too short to be useful; spare the upstream provider
    return get_geocoding_provider().search(q, limit=limit)
