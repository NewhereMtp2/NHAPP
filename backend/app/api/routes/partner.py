"""Partner self-service portal (ADR-037). A partner_admin/member manages their own
organization's events. Access is by role; event create/edit ownership is enforced in the
event service (_check_partner)."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.authz import require_roles
from app.db.session import get_db
from app.schemas.event import EventSummary
from app.schemas.offer import OfferSummary
from app.schemas.partner import PartnerContext
from app.services.events import build_summary
from app.services.images import cover_urls
from app.services.offers import build_summary as build_offer_summary
from app.services.offers import list_partner_offers, redemption_counts
from app.services.partner import list_partner_events, managed_partners

router = APIRouter(tags=["partner"])

_PARTNER_ROLES = ("partner_admin", "partner_member", "admin", "super_admin")


@router.get("/partner/context", response_model=list[PartnerContext])
def partner_context(
    current_user: CurrentUser = Depends(require_roles(*_PARTNER_ROLES)),
    db: Session = Depends(get_db),
) -> list[PartnerContext]:
    return [
        PartnerContext(
            id=p.id,
            name=p.name,
            city_id=p.city_id,
            organization_id=p.organization_id,
            role=role,
        )
        for p, role in managed_partners(db, current_user.id)
    ]


@router.get("/partner/events", response_model=list[EventSummary])
def partner_events(
    current_user: CurrentUser = Depends(require_roles(*_PARTNER_ROLES)),
    db: Session = Depends(get_db),
) -> list[EventSummary]:
    events = list_partner_events(db, current_user.id)
    covers = cover_urls(db, "event", [e.id for e in events])
    summaries = [build_summary(db, e) for e in events]
    for s in summaries:
        s.cover_url = covers.get(s.id)
    return summaries


@router.get("/partner/offers", response_model=list[OfferSummary])
def partner_offers(
    current_user: CurrentUser = Depends(require_roles(*_PARTNER_ROLES)),
    db: Session = Depends(get_db),
) -> list[OfferSummary]:
    offers = list_partner_offers(db, current_user.id)
    counts = redemption_counts(db, [o.id for o in offers])
    covers = cover_urls(db, "offer", [o.id for o in offers])
    summaries = [build_offer_summary(db, o, redemption_count=counts.get(o.id, 0)) for o in offers]
    for s in summaries:
        s.cover_url = covers.get(s.id)
    return summaries
