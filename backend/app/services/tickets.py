"""Ticket orders + issuance (ADR-017/018/025/031).

A paid ticket is for one occurrence. Account buyers may get the member discount; anonymous
buyers (public iframe) always pay the facial price with user_id null. Sold-out is checked
at checkout-session creation. The stub webhook marks the order paid and issues the ticket.
"""

from __future__ import annotations

import secrets
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import problem
from app.core.logging import get_logger
from app.models.event import Event, EventOccurrence
from app.models.payment import EventOrder, EventTicket
from app.providers.payments import CheckoutIntent, CheckoutSession, get_payment_provider
from app.services.capacity import is_sold_out
from app.services.pricing import compute_ticket_amount
from app.services.promo import record_redemption, validate_promo

logger = get_logger("app.tickets")


def _load(db: Session, occurrence_id: uuid.UUID) -> tuple[EventOccurrence, Event]:
    occ = db.get(EventOccurrence, occurrence_id)
    if occ is None:
        raise problem("occurrence_not_found")
    event = db.get(Event, occ.event_id)
    assert event is not None
    return occ, event


def create_ticket_order(
    db: Session,
    occurrence_id: uuid.UUID,
    *,
    user_id: uuid.UUID | None,
    email: str | None,
    holder_name: str | None,
    match_opt_in: bool,
    is_subscriber: bool,
    promo_code: str | None,
    require_published: bool = True,
) -> tuple[EventOrder, CheckoutSession]:
    occ, event = _load(db, occurrence_id)
    if require_published and event.status != "published":
        raise problem("occurrence_not_found")
    if occ.status != "scheduled":
        raise problem("occurrence_cancelled", "Occurrence is cancelled.")
    if event.is_free or not event.price_cents:
        raise problem("event_is_free")
    if is_sold_out(db, occ):
        raise problem("event_sold_out")

    promo = None
    if promo_code:
        promo = validate_promo(db, promo_code, "event_payment", event_id=event.id)

    # The member discount is NewHere-specific (goes into the Stripe line item), but the promo is
    # applied by Stripe via its mirrored coupon (ADR-025). So the line item carries the
    # member-discounted base (no promo) and we record the final amount the buyer pays on the order.
    base_amount = compute_ticket_amount(event, is_subscriber=is_subscriber, promo=None)
    final_amount = compute_ticket_amount(event, is_subscriber=is_subscriber, promo=promo)
    currency = event.currency or "eur"
    order = EventOrder(
        user_id=user_id,
        email=email,
        occurrence_id=occurrence_id,
        status="pending",
        amount_cents=final_amount,
        currency=currency,
    )
    db.add(order)
    db.flush()

    settings = get_settings()
    session = get_payment_provider().create_checkout_session(
        CheckoutIntent(
            mode="payment",
            reference=str(order.id),
            success_url=f"{settings.app_url}/app?checkout=success",
            cancel_url=f"{settings.app_url}/app?checkout=cancelled",
            amount_cents=base_amount,
            currency=currency,
            product_name=event.title,
            customer_email=email,
            stripe_coupon_id=promo.stripe_coupon_id if promo else None,
            tax_rate_id=settings.stripe_tax_rate_id or None,
        )
    )
    order.stripe_checkout_session_id = session.session_id

    if promo is not None:
        record_redemption(db, promo, user_id=user_id, event_order_id=order.id)

    # Stash holder details for issuance on the order's (single) future ticket.
    order_meta = EventTicket(
        event_order_id=order.id,
        occurrence_id=occurrence_id,
        user_id=user_id,
        holder_name=holder_name,
        match_opt_in=match_opt_in,
        status="pending",
    )
    db.add(order_meta)
    db.flush()
    logger.info(
        "ticket_order_created",
        extra={
            "extra_fields": {
                "order_id": str(order.id),
                "occurrence_id": str(occurrence_id),
                "amount_cents": final_amount,
                "user_id": str(user_id) if user_id else None,
            }
        },
    )
    return order, session


def complete_order(db: Session, order_id: uuid.UUID) -> EventTicket:
    """Stub webhook: mark the order paid and issue its ticket."""
    order = db.get(EventOrder, order_id)
    if order is None:
        raise problem("order_not_found")
    order.status = "paid"
    ticket = db.execute(
        select(EventTicket).where(EventTicket.event_order_id == order.id)
    ).scalar_one()
    ticket.status = "paid"
    ticket.qr_code = f"tkt_{secrets.token_urlsafe(9)}"
    db.flush()
    logger.info(
        "ticket_issued",
        extra={"extra_fields": {"order_id": str(order.id), "ticket_id": str(ticket.id)}},
    )
    return ticket
