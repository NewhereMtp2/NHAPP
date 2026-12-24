"""Offer endpoints: detail, create/update (admin/partner). Member listing lives in a later
increment. Ownership and city scoping are enforced in the offer service (ADR-013/014/046)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, get_current_user
from app.core.analytics import track
from app.core.authz import filter_by_city, require_roles
from app.core.errors import problem
from app.db.session import get_db
from app.models.offer import Offer
from app.schemas.event import DuplicateRequest
from app.schemas.moderation import ModerationReject
from app.schemas.offer import (
    OfferCreate,
    OfferDetail,
    OfferPage,
    OfferRedeemRequest,
    OfferRedemptionResponse,
    OfferSummary,
    OfferUpdate,
)
from app.services.images import cover_urls
from app.services.offers import (
    approve_offer,
    build_detail,
    build_summary,
    create_offer,
    delete_offer,
    duplicate_offer,
    list_offers,
    my_times_used_map,
    redeem_offer,
    redeemed_offer_ids,
    redemption_counts,
    reject_offer,
    update_offer,
)
from app.services.partner_visibility import partner_hidden

router = APIRouter(tags=["offers"])

_EDITOR_ROLES = ("admin", "super_admin", "partner_admin", "partner_member")


@router.get("/offers", response_model=list[OfferSummary])
def list_offers_route(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    status: str | None = Query(default=None),
    offer_type: str | None = Query(default=None),
    partner_id: uuid.UUID | None = Query(default=None),
    first_party: bool = Query(default=False),
    limit: int = Query(default=20, ge=1, le=100),
) -> list[OfferSummary]:
    offers = list_offers(
        db,
        current_user,
        status=status,
        offer_type=offer_type,
        partner_id=partner_id,
        first_party=first_party,
        limit=limit,
    )
    ids = [o.id for o in offers]
    redeemed = redeemed_offer_ids(db, current_user.id, ids)
    covers = cover_urls(db, "offer", ids)
    mine = my_times_used_map(db, current_user.id, ids)
    totals = redemption_counts(db, ids)
    summaries = [
        build_summary(
            db,
            o,
            redeemed=o.id in redeemed,
            my_times_used=mine.get(o.id, 0),
            redemption_count=totals.get(o.id, 0),
        )
        for o in offers
    ]
    for s in summaries:
        s.cover_url = covers.get(s.id)
    return summaries


@router.get("/admin/offers", response_model=OfferPage)
def admin_list_offers(
    current_user: CurrentUser = Depends(require_roles("admin", "super_admin")),
    db: Session = Depends(get_db),
    first_party: bool = Query(default=False),
    status: str | None = Query(default=None),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> OfferPage:
    """Offset-paginated, city-scoped admin offer list (ADR-064). `first_party=true` keeps only
    NewHere-published offers (no partner) for the back-office content screen. `status=active` is a
    convenience meaning "everything except archived" (the default list tab, ADR-073)."""
    base = filter_by_city(select(Offer), Offer, current_user)
    if first_party:
        base = base.where(Offer.partner_id.is_(None))
    if status == "active":
        base = base.where(Offer.status != "archived")
    elif status:
        base = base.where(Offer.status == status)

    total = db.execute(select(func.count()).select_from(base.subquery())).scalar_one()
    stmt = (
        base.order_by(Offer.is_featured.desc(), Offer.created_at.desc()).limit(limit).offset(offset)
    )
    offers = list(db.execute(stmt).scalars())
    covers = cover_urls(db, "offer", [o.id for o in offers])
    summaries = [build_summary(db, o, redeemed=False) for o in offers]
    for s in summaries:
        s.cover_url = covers.get(s.id)
    return OfferPage(items=summaries, total=total, limit=limit, offset=offset)


@router.get("/offers/{offer_id}", response_model=OfferDetail)
def get_offer(
    offer_id: uuid.UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OfferDetail:
    offer = db.get(Offer, offer_id)
    visible_city = offer is not None and (
        current_user.can_access_all_cities or offer.city_id in current_user.allowed_city_ids
    )
    is_staff = current_user.has_role(*_EDITOR_ROLES)
    if offer is None or not visible_city or (offer.status != "published" and not is_staff):
        raise problem("offer_not_found")
    if not is_staff and partner_hidden(db, offer.partner_id):
        raise problem("offer_not_found")
    return build_detail(db, offer, user_id=current_user.id)


@router.post("/offers", response_model=OfferDetail, status_code=201)
def post_offer(
    body: OfferCreate,
    current_user: CurrentUser = Depends(require_roles(*_EDITOR_ROLES)),
    db: Session = Depends(get_db),
) -> OfferDetail:
    offer = create_offer(db, current_user, body)
    track("offer_created", {"offer_id": str(offer.id)})
    return build_detail(db, offer, user_id=current_user.id)


@router.patch("/offers/{offer_id}", response_model=OfferDetail)
def patch_offer(
    offer_id: uuid.UUID,
    body: OfferUpdate,
    current_user: CurrentUser = Depends(require_roles(*_EDITOR_ROLES)),
    db: Session = Depends(get_db),
) -> OfferDetail:
    offer = update_offer(db, current_user, offer_id, body)
    return build_detail(db, offer, user_id=current_user.id)


@router.delete("/offers/{offer_id}", status_code=204)
def delete_offer_endpoint(
    offer_id: uuid.UUID,
    current_user: CurrentUser = Depends(require_roles(*_EDITOR_ROLES)),
    db: Session = Depends(get_db),
) -> None:
    """Delete an offer never used (owner or admin); otherwise archive it (ADR-073)."""
    delete_offer(db, current_user, offer_id)
    track("offer_deleted", {"offer_id": str(offer_id)})


@router.post("/offers/{offer_id}/duplicate", response_model=OfferDetail, status_code=201)
def duplicate_offer_endpoint(
    offer_id: uuid.UUID,
    body: DuplicateRequest | None = None,
    current_user: CurrentUser = Depends(require_roles(*_EDITOR_ROLES)),
    db: Session = Depends(get_db),
) -> OfferDetail:
    """Copy a service/product into a new draft (ADR-086)."""
    copy = duplicate_offer(db, current_user, offer_id, title=(body.title if body else None))
    track("offer_duplicated", {"offer_id": str(offer_id), "copy_id": str(copy.id)})
    return build_detail(db, copy, user_id=current_user.id)


@router.post("/admin/offers/{offer_id}/approve", response_model=OfferDetail)
def approve_offer_endpoint(
    offer_id: uuid.UUID,
    current_user: CurrentUser = Depends(require_roles("admin", "super_admin")),
    db: Session = Depends(get_db),
) -> OfferDetail:
    """Admin approves a partner offer awaiting review → published (ADR-072)."""
    offer = approve_offer(db, current_user, offer_id)
    track("offer_approved", {"offer_id": str(offer_id)})
    return build_detail(db, offer, user_id=current_user.id)


@router.post("/admin/offers/{offer_id}/reject", response_model=OfferDetail)
def reject_offer_endpoint(
    offer_id: uuid.UUID,
    body: ModerationReject,
    current_user: CurrentUser = Depends(require_roles("admin", "super_admin")),
    db: Session = Depends(get_db),
) -> OfferDetail:
    """Admin rejects a partner offer awaiting review, with a reason for the partner (ADR-072)."""
    offer = reject_offer(db, current_user, offer_id, body.reason)
    track("offer_rejected", {"offer_id": str(offer_id)})
    return build_detail(db, offer, user_id=current_user.id)


@router.post("/offers/{offer_id}/redeem", response_model=OfferRedemptionResponse)
def redeem_offer_route(
    offer_id: uuid.UUID,
    body: OfferRedeemRequest | None = None,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OfferRedemptionResponse:
    body = body or OfferRedeemRequest()
    redemption = redeem_offer(
        db,
        current_user,
        offer_id,
        rating=body.rating,
        comment=body.comment,
        promo_code=body.promo_code,
    )
    track("offer_redeemed", {"offer_id": str(offer_id)})
    return OfferRedemptionResponse(
        offer_id=offer_id,
        status=redemption.status,
        times_used=redemption.times_used,
        redeemed_at=redemption.redeemed_at,
        rating=redemption.rating,
        comment=redemption.comment,
        promo_code=body.promo_code,
    )
