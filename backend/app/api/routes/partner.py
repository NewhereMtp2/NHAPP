"""Partner self-service portal (ADR-037). A partner_admin/member manages their own
organization's events. Access is by role; event create/edit ownership is enforced in the
event service (_check_partner)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.analytics import track
from app.core.authz import require_roles
from app.db.session import get_db
from app.schemas.event import EventSummary
from app.schemas.offer import OfferSummary
from app.schemas.partner import (
    OnboardingLink,
    PartnerContext,
    PartnerInvoiceItem,
    PartnerPayments,
    PartnerPayoutItem,
    PartnerProfile,
    PartnerProfileUpdate,
)
from app.schemas.promo import PartnerPromoCreate, PromoResponse
from app.services.events import build_summary
from app.services.images import cover_urls
from app.services.offers import build_summary as build_offer_summary
from app.services.offers import list_partner_offers, redemption_counts
from app.services.partner import (
    get_managed_partner,
    list_partner_events,
    managed_partner_ids,
    managed_partners,
    update_partner_profile,
)
from app.services.promo import create_partner_promo, list_partner_promos

router = APIRouter(tags=["partner"])

_PARTNER_ROLES = ("partner_admin", "partner_member", "admin", "super_admin")


def _promo_response(promo) -> PromoResponse:  # type: ignore[no-untyped-def]
    return PromoResponse(
        id=promo.id,
        code=promo.code,
        kind=promo.kind,
        discount_type=promo.discount_type,
        discount_value=promo.discount_value,
        currency=promo.currency,
        owner_partner_id=promo.owner_partner_id,
        event_id=promo.event_id,
        offer_id=promo.offer_id,
        max_uses=promo.max_uses,
        used_count=promo.used_count,
        status=promo.status,
        stripe_coupon_id=promo.stripe_coupon_id,
    )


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


@router.get("/partner/profile/{partner_id}", response_model=PartnerProfile)
def get_partner_profile(
    partner_id: uuid.UUID,
    current_user: CurrentUser = Depends(require_roles(*_PARTNER_ROLES)),
    db: Session = Depends(get_db),
) -> PartnerProfile:
    return PartnerProfile.model_validate(get_managed_partner(db, current_user, partner_id))


@router.patch("/partner/profile/{partner_id}", response_model=PartnerProfile)
def patch_partner_profile(
    partner_id: uuid.UUID,
    body: PartnerProfileUpdate,
    current_user: CurrentUser = Depends(require_roles(*_PARTNER_ROLES)),
    db: Session = Depends(get_db),
) -> PartnerProfile:
    partner = update_partner_profile(
        db, current_user, partner_id, body.model_dump(exclude_unset=True)
    )
    return PartnerProfile.model_validate(partner)


@router.get("/partner/promo-codes", response_model=list[PromoResponse])
def partner_promo_codes(
    current_user: CurrentUser = Depends(require_roles(*_PARTNER_ROLES)),
    db: Session = Depends(get_db),
) -> list[PromoResponse]:
    promos = list_partner_promos(db, managed_partner_ids(db, current_user.id))
    return [_promo_response(p) for p in promos]


@router.post("/partner/promo-codes", response_model=PromoResponse, status_code=201)
def create_partner_promo_code(
    body: PartnerPromoCreate,
    current_user: CurrentUser = Depends(require_roles(*_PARTNER_ROLES)),
    db: Session = Depends(get_db),
) -> PromoResponse:
    """Create a discount the partner owns: a subscription coupon (20% by default,
    ADR-025/partner.md), an event coupon, or one scoped to one of their services & produits
    (ADR-085)."""
    promo = create_partner_promo(
        db,
        current_user,
        partner_id=body.partner_id,
        code=body.code,
        kind=body.kind,
        discount_type=body.discount_type,
        discount_value=body.discount_value,
        currency=body.currency,
        event_id=body.event_id,
        offer_id=body.offer_id,
        max_uses=body.max_uses,
        valid_until=body.valid_until,
    )
    track("partner_promo_created", {"code": promo.code})
    return _promo_response(promo)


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


# ---- Stripe Connect (ADR-105) --------------------------------------------------------------


@router.get("/partner/payments/{partner_id}", response_model=PartnerPayments)
def partner_payments(
    partner_id: uuid.UUID,
    current_user: CurrentUser = Depends(require_roles(*_PARTNER_ROLES)),
    db: Session = Depends(get_db),
) -> PartnerPayments:
    from app.services import stripe_connect

    return PartnerPayments(
        **stripe_connect.summary(stripe_connect.get_status(db, current_user, partner_id))
    )


@router.post("/partner/payments/{partner_id}/onboarding", response_model=OnboardingLink)
def partner_payments_onboarding(
    partner_id: uuid.UUID,
    current_user: CurrentUser = Depends(require_roles(*_PARTNER_ROLES)),
    db: Session = Depends(get_db),
) -> OnboardingLink:
    """Open (or resume) the partner's Stripe onboarding: returns a one-time Stripe link."""
    from app.services import stripe_connect

    url = stripe_connect.start_onboarding(db, current_user, partner_id)
    track("partner_stripe_onboarding_started", {"partner_id": str(partner_id)})
    return OnboardingLink(url=url)


@router.post("/partner/payments/{partner_id}/refresh", response_model=PartnerPayments)
def partner_payments_refresh(
    partner_id: uuid.UUID,
    current_user: CurrentUser = Depends(require_roles(*_PARTNER_ROLES)),
    db: Session = Depends(get_db),
) -> PartnerPayments:
    from app.services import stripe_connect

    partner = stripe_connect.refresh(db, current_user, partner_id)
    return PartnerPayments(**stripe_connect.summary(partner))


@router.get("/partner/payments/{partner_id}/payouts", response_model=list[PartnerPayoutItem])
def partner_payments_payouts(
    partner_id: uuid.UUID,
    current_user: CurrentUser = Depends(require_roles(*_PARTNER_ROLES)),
    db: Session = Depends(get_db),
) -> list[PartnerPayoutItem]:
    """The partner's payouts, newest first: its sales paid out to its bank 7 days after each
    date (ADR-108)."""
    from app.services import stripe_connect
    from app.services.payouts import partner_payouts

    partner = stripe_connect.get_status(db, current_user, partner_id)  # authorizes
    return [
        PartnerPayoutItem.model_validate(p, from_attributes=True)
        for p in partner_payouts(db, partner.id)
    ]


@router.get("/partner/payments/{partner_id}/invoices", response_model=list[PartnerInvoiceItem])
def partner_payments_invoices(
    partner_id: uuid.UUID,
    current_user: CurrentUser = Depends(require_roles(*_PARTNER_ROLES)),
    db: Session = Depends(get_db),
) -> list[PartnerInvoiceItem]:
    """New Here's monthly commission invoices and credit notes for the partner, newest first,
    with the Stripe PDF (ADR-109)."""
    from app.services import stripe_connect
    from app.services.commission_invoices import partner_invoices

    partner = stripe_connect.get_status(db, current_user, partner_id)  # authorizes
    return [
        PartnerInvoiceItem.model_validate(i, from_attributes=True)
        for i in partner_invoices(db, partner.id)
    ]
