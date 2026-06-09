"""Unauthenticated public surface for the corporate-site iframe (ADR-017)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.analytics import track
from app.db.session import get_db
from app.schemas.billing import CheckoutResponse
from app.schemas.public import (
    AnonymousCheckoutRequest,
    AnonymousRegisterRequest,
    AnonymousRegisterResponse,
    PublicEventDetail,
)
from app.services.public import anonymous_register, public_event_detail
from app.services.tickets import create_ticket_order

router = APIRouter(tags=["public"])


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
