"""Top-level API router aggregating all feature routers."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from app.api.routes import (
    account,
    admin_backoffice,
    admin_moderation,
    admin_offers,
    admin_partners,
    admin_promos,
    admin_recommendations,
    admin_scraped,
    auth,
    billing,
    categories,
    checkin,
    events,
    exports,
    geocoding,
    health,
    images,
    internal,
    invitations,
    legal,
    match_access,
    notifications,
    occurrences,
    offer_wizard,
    offers,
    partner,
    partners,
    profile,
    public,
    recommendations,
    uploads,
)
from app.core.authz import require_subscription

api_router = APIRouter()

# Exempt surfaces (ADR-016): auth, billing/checkout, account, health, /public/*.
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(account.router)
api_router.include_router(billing.router)
api_router.include_router(public.router)
# Internal (own key) and admin review (own role guard) are not subscription-gated.
api_router.include_router(internal.router)
api_router.include_router(admin_scraped.router)
api_router.include_router(admin_backoffice.router)
api_router.include_router(admin_partners.router)
api_router.include_router(admin_offers.router)
api_router.include_router(admin_promos.router)
api_router.include_router(admin_moderation.router)
api_router.include_router(admin_recommendations.router)
api_router.include_router(partner.router)
# Offer wizard (ADR-102): partners + admins, own access checks, not subscription-gated.
api_router.include_router(offer_wizard.router)
# Legal versions + partner PDFs (ADR-103): own guards; /public/legal is anonymous.
api_router.include_router(legal.router)
api_router.include_router(exports.router)
# Address autocomplete proxy — editor-only role guard, not subscription-gated (ADR-065).
api_router.include_router(geocoding.router)
api_router.include_router(invitations.router)
api_router.include_router(checkin.router)
# Match-only magic-link access for anonymous attendees — token is the credential, gate bypassed.
api_router.include_router(match_access.router)

# Gated app surfaces — require an active subscription (staff/partner bypass in the dep).
_gated = [Depends(require_subscription)]
api_router.include_router(categories.router, dependencies=_gated)
api_router.include_router(profile.router, dependencies=_gated)
api_router.include_router(partners.router, dependencies=_gated)
api_router.include_router(events.router, dependencies=_gated)
api_router.include_router(offers.router, dependencies=_gated)
api_router.include_router(images.router, dependencies=_gated)
api_router.include_router(occurrences.router, dependencies=_gated)
api_router.include_router(recommendations.router, dependencies=_gated)
api_router.include_router(notifications.router, dependencies=_gated)
api_router.include_router(uploads.router, dependencies=_gated)
