"""Paid admissions (ADR-017/018/025/031, participant-first ADR-024).

A paid checkout creates an `event_orders` row (the PAYMENT record, carrying the attendee details).
On payment completion the order materializes the attendee as an `event_participants` row
(access='paid', linked via order.participant_id) — the same admission table as free registrations.
Account buyers may get the member discount; anonymous buyers (public iframe) pay facial with
user_id null. The member discount is applied locally (line item); the promo is a Stripe coupon.
"""

from __future__ import annotations

import secrets
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import problem
from app.core.logging import get_logger
from app.models.event import Event, EventOccurrence
from app.models.participant import EventParticipant
from app.models.payment import EventOrder
from app.providers.payments import CheckoutIntent, CheckoutSession, get_payment_provider
from app.services.capacity import is_sold_out
from app.services.events import assert_registerable
from app.services.partner_visibility import partner_hidden
from app.services.pricing import compute_ticket_amount
from app.services.promo import record_redemption, validate_promo

logger = get_logger("app.tickets")


@dataclass(frozen=True)
class GuestCheckout:
    """Porte B guest details carried on the order (ADR-093)."""

    locale: str
    ref_partner_id: uuid.UUID | None
    consent_at: datetime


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
    guest: GuestCheckout | None = None,
) -> tuple[EventOrder, CheckoutSession]:
    occ, event = _load(db, occurrence_id)
    if require_published and event.status != "published":
        raise problem("occurrence_not_found")
    if partner_hidden(db, event.partner_id):  # a suspended partner stops selling (ADR-111)
        raise problem("occurrence_not_found")
    if occ.status != "scheduled":
        raise problem("occurrence_cancelled", "Occurrence is cancelled.")
    assert_registerable(event)
    if event.is_free or not event.price_cents:
        raise problem("event_is_free")
    if is_sold_out(db, occ):
        raise problem("event_sold_out")

    promo = None
    if promo_code:
        promo = validate_promo(db, promo_code, "event_payment", event_id=event.id)

    # Member discount is local (in the Stripe line item); the promo is applied by Stripe via its
    # mirrored coupon (ADR-025). The order records the final amount the buyer pays.
    base_amount = compute_ticket_amount(event, is_subscriber=is_subscriber, promo=None)
    final_amount = compute_ticket_amount(event, is_subscriber=is_subscriber, promo=promo)
    currency = event.currency or "eur"
    order = EventOrder(
        user_id=user_id,
        email=email,
        holder_name=holder_name,
        match_opt_in=match_opt_in,
        occurrence_id=occurrence_id,
        status="pending",
        amount_cents=final_amount,
        currency=currency,
    )
    if guest is not None:
        order.locale = guest.locale
        order.ref_partner_id = guest.ref_partner_id
        order.adult_confirmed_at = guest.consent_at
        order.terms_accepted_at = guest.consent_at
    db.add(order)
    db.flush()
    if guest is not None:  # the versions the guest accepted (ADR-103)
        from app.services.legal import record_acceptance

        record_acceptance(db, context="guest", email=order.email)

    # Lot D2 (ADR-106): a partner's sale is paid out to its Stripe account (destination charge),
    # New Here keeping its commission as the application fee.
    from app.services.stripe_connect import sale_routing

    account_id, fee = sale_routing(db, event, final_amount)
    order.stripe_account_id = account_id
    if fee is not None:
        order.application_fee_cents = fee.total_cents
        order.commission_cents = fee.commission_cents
        order.payment_fee_cents = fee.payment_fee_cents

    settings = get_settings()
    session = get_payment_provider().create_checkout_session(
        CheckoutIntent(
            mode="payment",
            reference=str(order.id),
            # A guest has no /app to land on: back to the public page, which shows the
            # confirmation (B-3) or, on a refused payment, the form with its data kept (ADR-093).
            success_url=(
                f"{settings.app_url}/public/events/{event.slug}?checkout=success&order={order.id}"
                if guest is not None
                else f"{settings.app_url}/app?checkout=success"
            ),
            cancel_url=(
                f"{settings.app_url}/public/events/{event.slug}?checkout=cancelled"
                if guest is not None
                else f"{settings.app_url}/app?checkout=cancelled"
            ),
            amount_cents=base_amount,
            currency=currency,
            product_name=event.title,
            customer_email=email,
            stripe_coupon_id=promo.stripe_coupon_id if promo else None,
            tax_rate_id=settings.stripe_tax_rate_id or None,
            metadata={
                "newhere_order_id": str(order.id),
                "newhere_event_id": str(event.id),
                "newhere_occurrence_id": str(occurrence_id),
            },
            connected_account_id=account_id,
            application_fee_cents=fee.total_cents if fee else None,
        )
    )
    order.stripe_checkout_session_id = session.session_id

    if promo is not None:
        record_redemption(db, promo, user_id=user_id, event_order_id=order.id)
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


def complete_order(
    db: Session, order_id: uuid.UUID, *, payment_intent_id: str | None = None
) -> EventParticipant:
    """Mark the order paid and materialize the paid admission (event_participants). Idempotent.
    `payment_intent_id` (from the webhook) is stored for one-click manual refunds (ADR-073)."""
    order = db.get(EventOrder, order_id)
    if order is None:
        raise problem("order_not_found")
    if payment_intent_id and not order.stripe_payment_intent_id:
        order.stripe_payment_intent_id = payment_intent_id
    if order.participant_id is not None:
        existing = db.get(EventParticipant, order.participant_id)
        if existing is not None:
            return existing  # already completed

    order.status = "paid"
    order.paid_at = datetime.now(UTC)
    guest = order.user_id is None
    if guest:
        # « Email déjà lié à un compte : l'achat lui est rattaché automatiquement » (ADR-093).
        from app.services.guest_purchase import account_for_email

        owner = account_for_email(db, order.email)
        if owner is not None and not _holds(db, owner.id, order.occurrence_id):
            order.user_id = owner.id
    # Reuse an existing admission for this attendee if any (e.g. a retried/double purchase),
    # otherwise create the paid participant. The unique (occurrence, user/email) holds.
    participant = _find_existing(db, order)
    if participant is None:
        participant = EventParticipant(
            occurrence_id=order.occurrence_id,
            user_id=order.user_id,
            display_name=order.holder_name or _fallback_name(order.email),
            email=order.email,
            access="paid",
            is_matchable=order.match_opt_in,
            status="registered",
            attendance_status="registered",
            locale=order.locale,
            ref_partner_id=order.ref_partner_id,
            adult_confirmed_at=order.adult_confirmed_at,
            terms_accepted_at=order.terms_accepted_at,
            qr_code=f"tkt_{secrets.token_urlsafe(9)}",
        )
        db.add(participant)
        db.flush()
    order.participant_id = participant.id
    db.flush()
    logger.info(
        "ticket_issued",
        extra={"extra_fields": {"order_id": str(order.id), "participant_id": str(participant.id)}},
    )
    if guest:
        from app.core.analytics import track

        track(
            "guest_purchase_completed",
            {
                "order_id": str(order.id),
                "amount_cents": order.amount_cents,
                "partner_id": str(order.ref_partner_id) if order.ref_partner_id else None,
                "linked_to_account": order.user_id is not None,
            },
        )
    _send_confirmation(db, order, participant)
    return participant


def _holds(db: Session, user_id: uuid.UUID, occurrence_id: uuid.UUID) -> bool:
    return (
        db.execute(
            select(EventParticipant.id).where(
                EventParticipant.user_id == user_id,
                EventParticipant.occurrence_id == occurrence_id,
            )
        ).first()
        is not None
    )


def _send_confirmation(db: Session, order: EventOrder, participant: EventParticipant) -> None:
    """Email the buyer their ticket confirmation (ADR-066, full recap ADR-101) and alert the
    organiser. Best-effort: a delivery failure must never fail the webhook (Stripe would retry
    the whole event)."""
    from app.services.event_emails import confirm_registration

    occ = db.get(EventOccurrence, order.occurrence_id)
    event = db.get(Event, occ.event_id) if occ is not None else None
    if occ is None or event is None:
        return
    confirm_registration(
        db,
        participant,
        occ,
        event,
        amount_cents=order.amount_cents,
        currency=order.currency,
        holder_name=order.holder_name,
        locale=order.locale,
        activation_url=_activation_url(order.email, order.locale)
        if order.user_id is None
        else None,
    )


def _activation_url(email: str | None, locale: str) -> str | None:
    """« Activer mon espace » (M4): the email is prefilled on the activation screen."""
    if not email:
        return None
    from urllib.parse import urlencode

    qs = urlencode({"email": email, "lang": locale, "step": "M4"})
    return f"{get_settings().app_url}/activate?{qs}"


def _find_existing(db: Session, order: EventOrder) -> EventParticipant | None:
    if order.user_id is not None:
        cond = EventParticipant.user_id == order.user_id
    elif order.email:
        cond = EventParticipant.email == order.email
    else:
        return None
    return db.execute(
        select(EventParticipant).where(EventParticipant.occurrence_id == order.occurrence_id, cond)
    ).scalar_one_or_none()


def _fallback_name(email: str | None) -> str:
    return email.split("@")[0] if email else "Participant"
