"""Top-level API router aggregating all feature routers."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from app.api.routes import (
    auth,
    billing,
    categories,
    events,
    health,
    occurrences,
    partners,
    profile,
    public,
)
from app.core.authz import require_subscription

api_router = APIRouter()

# Exempt surfaces (ADR-016): auth, billing/checkout, account, health, /public/*.
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(billing.router)
api_router.include_router(public.router)

# Gated app surfaces — require an active subscription (staff/partner bypass in the dep).
_gated = [Depends(require_subscription)]
api_router.include_router(categories.router, dependencies=_gated)
api_router.include_router(profile.router, dependencies=_gated)
api_router.include_router(partners.router, dependencies=_gated)
api_router.include_router(events.router, dependencies=_gated)
api_router.include_router(occurrences.router, dependencies=_gated)
