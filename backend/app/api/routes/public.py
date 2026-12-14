"""Unauthenticated public surface for the corporate-site iframe (ADR-017)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Path, Query, Response
from sqlalchemy.orm import Session

from app.core.analytics import track
from app.core.errors import problem
from app.db.session import get_db
from app.schemas.billing import CheckoutResponse
from app.schemas.public import (
    AnonymousCheckoutRequest,
    AnonymousRegisterRequest,
    AnonymousRegisterResponse,
    GuestOrderStatus,
    PublicCategory,
    PublicEventDetail,
    PublicEventPage,
    PublicOfferPage,
    UnsubscribeRequest,
    WaitlistRequest,
)
from app.services.guest_purchase import (
    join_waitlist,
    normalize_locale,
    require_guest_consent,
    resolve_ref,
)
from app.services.public import (
    anonymous_register,
    guest_order_status,
    public_categories,
    public_event_detail,
    public_event_list,
    public_offer_list,
)
from app.services.tickets import GuestCheckout, create_ticket_order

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
    lang: str | None = Query(default=None, pattern="^(fr|en|es)$"),
) -> PublicEventPage:
    """Published upcoming events of the active city, for the corporate-site embed (ADR-077)."""
    return public_event_list(
        db, category=category, is_free=is_free, q=q, limit=limit, offset=offset, lang=lang
    )


@router.get("/public/offers", response_model=PublicOfferPage)
def public_offers(
    db: Session = Depends(get_db),
    offer_type: str | None = Query(default=None),
    q: str | None = Query(default=None, max_length=120),
    limit: int = Query(default=12, ge=1, le=_MAX_PAGE),
    offset: int = Query(default=0, ge=0),
    lang: str | None = Query(default=None, pattern="^(fr|en|es)$"),
) -> PublicOfferPage:
    """Published, in-window offers of the active city, for the corporate-site embed (ADR-077)."""
    return public_offer_list(db, offer_type=offer_type, q=q, limit=limit, offset=offset, lang=lang)


@router.get("/public/tickets/{code}/qr.png", response_class=Response)
def ticket_qr(code: str = Path(pattern=r"^tkt_[A-Za-z0-9_-]{6,40}$")) -> Response:
    """The QR image embedded in a registration email (ADR-101). It only encodes the code given in
    the URL — no lookup, so it reveals nothing about who holds it."""
    from app.services.event_emails import qr_png

    return Response(
        qr_png(code),
        media_type="image/png",
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )


@router.get("/public/categories", response_model=list[PublicCategory])
def public_category_list(db: Session = Depends(get_db)) -> list[PublicCategory]:
    """Filter vocabulary for the public event list (the app's /categories needs a session)."""
    return public_categories(db)


@router.get("/public/events/{slug}", response_model=PublicEventDetail)
def public_event(
    slug: str,
    db: Session = Depends(get_db),
    lang: str | None = Query(default=None, pattern="^(fr|en|es)$"),
) -> PublicEventDetail:
    return public_event_detail(db, slug, lang)


@router.post(
    "/public/occurrences/{occurrence_id}/register", response_model=AnonymousRegisterResponse
)
def public_register(
    occurrence_id: uuid.UUID,
    body: AnonymousRegisterRequest,
    db: Session = Depends(get_db),
) -> AnonymousRegisterResponse:
    guest = _guest(
        db,
        body.adult_confirmed,
        body.terms_accepted,
        body.locale,
        body.ref,
        match_opt_in=body.match_opt_in,
        matching_consent=body.matching_consent,
    )
    reg = anonymous_register(
        db, occurrence_id, body.name, str(body.email), body.match_opt_in, guest
    )
    track(
        "public_registered",
        {"occurrence_id": str(occurrence_id), "partner_id": _pid(guest)},
    )
    return AnonymousRegisterResponse(id=reg.id, status=reg.status)


@router.post("/public/occurrences/{occurrence_id}/checkout", response_model=CheckoutResponse)
def public_checkout(
    occurrence_id: uuid.UUID,
    body: AnonymousCheckoutRequest,
    db: Session = Depends(get_db),
) -> CheckoutResponse:
    guest = _guest(
        db,
        body.adult_confirmed,
        body.terms_accepted,
        body.locale,
        body.ref,
        match_opt_in=body.match_opt_in,
        matching_consent=body.matching_consent,
    )
    order, session = create_ticket_order(
        db,
        occurrence_id,
        user_id=None,  # anonymous: user_id null (ADR-017)
        email=str(body.email),
        holder_name=body.name,
        match_opt_in=body.match_opt_in,
        is_subscriber=False,  # anonymous always pays facial price
        promo_code=body.promo_code,
        guest=guest,
    )
    track(
        "guest_checkout_started",
        {
            "occurrence_id": str(occurrence_id),
            "partner_id": _pid(guest),
            "amount_cents": order.amount_cents,
        },
    )
    return CheckoutResponse(
        checkout_url=session.url,
        session_id=session.session_id,
        order_id=order.id,
        amount_cents=order.amount_cents,
    )


@router.post("/public/journey-unsubscribe", status_code=204)
def public_journey_unsubscribe(body: UnsubscribeRequest, db: Session = Depends(get_db)) -> None:
    """One-click opt-out of M6 « Activer le matching » (ADR-096), from the email link. A POST
    behind a button, so link scanners never unsubscribe anyone."""
    from app.services.journey_reminders import unsubscribe_m6

    unsubscribe_m6(db, str(body.email), body.t)


@router.post("/public/occurrences/{occurrence_id}/waitlist", status_code=204)
def public_waitlist(
    occurrence_id: uuid.UUID, body: WaitlistRequest, db: Session = Depends(get_db)
) -> None:
    """« Prévenez-moi » when the occurrence is full (porte B, ADR-093)."""
    join_waitlist(db, occurrence_id, str(body.email), body.locale, body.ref)


@router.get("/public/orders/{order_id}", response_model=GuestOrderStatus)
def public_order(order_id: uuid.UUID, db: Session = Depends(get_db)) -> GuestOrderStatus:
    """B-3 confirmation after the Stripe return (ADR-093)."""
    return guest_order_status(db, order_id)


def _guest(
    db: Session,
    adult: bool,
    terms: bool,
    locale: str | None,
    ref: str | None,
    *,
    match_opt_in: bool = False,
    matching_consent: bool = False,
) -> GuestCheckout:
    consent_at = require_guest_consent(adult, terms)
    if match_opt_in and not matching_consent:
        raise problem("matching_consent_required")
    partner = resolve_ref(db, ref)
    return GuestCheckout(
        locale=normalize_locale(locale),
        ref_partner_id=partner.id if partner else None,
        consent_at=consent_at,
    )


def _pid(guest: GuestCheckout) -> str | None:
    return str(guest.ref_partner_id) if guest.ref_partner_id else None
