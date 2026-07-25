"""Unauthenticated public surface for the corporate-site iframe (ADR-017)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.analytics import track
from app.db.session import get_db
from app.schemas.billing import CheckoutResponse
from app.schemas.public import (
    AnonymousCheckoutRequest,
    AnonymousRegisterRequest,
    AnonymousRegisterResponse,
    PublicCategory,
    PublicEventDetail,
    PublicEventPage,
    PublicOfferPage,
)
from app.services.public import (
    anonymous_register,
    public_categories,
    public_event_detail,
    public_event_list,
    public_offer_list,
)
from app.services.tickets import create_ticket_order

router = APIRouter(tags=["public"])

# The embed is a browsable list, so pages are small and the ceiling is low: an anonymous caller
# should not be able to pull the whole catalogue in one request.
_MAX_PAGE = 50


@router.get("/public/events", response_model=PublicEventPage)
def public_events(
    db: Session = Depends(get_db),
    category: str | None = Query(default=None),
    is_free: bool | None = Query(default=None),
    q: str | None = Query(default=None, max_length=120),
    limit: int = Query(default=12, ge=1, le=_MAX_PAGE),
    offset: int = Query(default=0, ge=0),
) -> PublicEventPage:
    """Published upcoming events of the active city, for the corporate-site embed (ADR-077)."""
    return public_event_list(
        db, category=category, is_free=is_free, q=q, limit=limit, offset=offset
    )


@router.get("/public/offers", response_model=PublicOfferPage)
def public_offers(
    db: Session = Depends(get_db),
    offer_type: str | None = Query(default=None),
    q: str | None = Query(default=None, max_length=120),
    limit: int = Query(default=12, ge=1, le=_MAX_PAGE),
    offset: int = Query(default=0, ge=0),
) -> PublicOfferPage:
    """Published, in-window offers of the active city, for the corporate-site embed (ADR-077)."""
    return public_offer_list(db, offer_type=offer_type, q=q, limit=limit, offset=offset)


@router.get("/public/categories", response_model=list[PublicCategory])
def public_category_list(db: Session = Depends(get_db)) -> list[PublicCategory]:
    """Filter vocabulary for the public event list (the app's /categories needs a session)."""
    return public_categories(db)


@router.get("/public/events/{slug}", response_model=PublicEventDetail)
def public_event(slug: str, db: Session = Depends(get_db)) -> PublicEventDetail:
    return public_event_detail(db, slug)


@router.post(
    "/public/occurrences/{occurrence_id}/register", response_model=AnonymousRegisterResponse
)
def public_register(
    occurrence_id: uuid.UUID,
    body: AnonymousRegisterRequest,
    db: Session = Depends(get_db),
) -> AnonymousRegisterResponse:
    reg = anonymous_register(db, occurrence_id, body.name, str(body.email), body.match_opt_in)
    track("public_registered", {"occurrence_id": str(occurrence_id)})
    return AnonymousRegisterResponse(id=reg.id, status=reg.status)


@router.post("/public/occurrences/{occurrence_id}/checkout", response_model=CheckoutResponse)
def public_checkout(
    occurrence_id: uuid.UUID,
    body: AnonymousCheckoutRequest,
    db: Session = Depends(get_db),
) -> CheckoutResponse:
    order, session = create_ticket_order(
        db,
        occurrence_id,
        user_id=None,  # anonymous: user_id null (ADR-017)
        email=str(body.email),
        holder_name=body.name,
        match_opt_in=body.match_opt_in,
        is_subscriber=False,  # anonymous always pays facial price
        promo_code=body.promo_code,
    )
    track("public_checkout_created", {"occurrence_id": str(occurrence_id)})
    return CheckoutResponse(
        checkout_url=session.url,
        session_id=session.session_id,
        order_id=order.id,
        amount_cents=order.amount_cents,
    )
