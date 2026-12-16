"""Issuing real refunds (ADR-088).

Until now a refund was a *record*: cancelling an occurrence flipped its paid orders to
`refunded` and left an operator to move the money by hand in the Stripe dashboard. That is a
database that lies — our order said refunded while Stripe still said paid — and it does not
scale past a handful of tickets.

This module is the one place that actually asks the provider for money back. Two callers: the
admin "Rembourser" button on a single order, and the occurrence-cancel / event-archive sweep.
Both go through `refund_order`, so the rules live once:

- The refund is issued **before** the order is marked refunded. A failed call leaves the order
  `paid`, which is the truth, and surfaces the error to the caller — an order marked refunded
  that Stripe never refunded is the one state nobody can detect later.
- An order with no PaymentIntent (stub-mode, or a free admission recorded as an order) is marked
  refunded without calling anyone: there is nothing to give back.
- Refunding is idempotent by status: an already-refunded order is a no-op, not an error, so a
  retried sweep never double-refunds.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.errors import problem
from app.core.logging import get_logger
from app.models.event import Event, EventOccurrence
from app.models.participant import EventParticipant
from app.models.payment import EventOrder
from app.providers.payments import get_payment_provider
from app.services.audit import record_audit

logger = get_logger("app.refunds")


class RefundResult(dict):
    """`{order_id, amount_cents, refunded: bool, refund_id, error}` — a plain dict so the
    occurrence-cancel recap can keep serializing its refund list unchanged."""


def refund_order(
    db: Session, order: EventOrder, *, reason: str | None = None, partner_caused: bool = False
) -> RefundResult:
    """Give the money back for one order and mark it refunded. Never raises on a provider error:
    the sweep that cancels a whole occurrence must not abort halfway because one card refused —
    the failures come back in the result so the operator sees exactly what is left to do.

    `partner_caused` (ADR-107): on a partner sale, a refund the partner caused (it archived its
    event, or an admin acted at its request) lets New Here keep its fee — commission and payment
    fee — so the partner bears them; otherwise New Here gives its fee back."""
    base = RefundResult(
        order_id=str(order.id),
        participant_id=str(order.participant_id) if order.participant_id else None,
        user_id=str(order.user_id) if order.user_id else None,
        email=order.email,
        amount_cents=order.amount_cents,
        refunded=False,
        refund_id=None,
        error=None,
    )
    if order.status == "refunded":
        base["refunded"] = True
        base["refund_id"] = order.stripe_refund_id
        return base
    if order.status != "paid":
        base["error"] = "order_not_paid"
        return base

    if order.stripe_payment_intent_id:
        try:
            refund_id = get_payment_provider().refund_payment(
                order.stripe_payment_intent_id,
                connected_account_id=order.stripe_account_id,
                refund_application_fee=not partner_caused,
            )
        except Exception as exc:  # provider error — the order stays `paid` on purpose
            logger.warning(
                "refund_failed",
                extra={"extra_fields": {"order_id": str(order.id), "error": str(exc)}},
            )
            base["error"] = str(exc)
            return base
        order.stripe_refund_id = refund_id
        if order.stripe_account_id:
            order.application_fee_kept = partner_caused
        base["refund_id"] = refund_id

    order.status = "refunded"
    order.refunded_at = datetime.now(UTC)
    base["refunded"] = True
    db.flush()
    logger.info(
        "order_refunded",
        extra={
            "extra_fields": {
                "order_id": str(order.id),
                "amount_cents": order.amount_cents,
                "refund_id": base["refund_id"],
                "reason": reason,
            }
        },
    )
    return base


def refund_order_by_id(
    db: Session,
    current_user: CurrentUser,
    order_id: uuid.UUID,
    *,
    reason: str | None = None,
    partner_caused: bool = False,
) -> RefundResult:
    """The admin "Rembourser" button (ADR-088). Admin-only and city-scoped: the money is on
    NewHere's Stripe account, so a partner can ask for a refund but never issue one.

    Refunding also **cancels the admission**: a refunded ticket that still holds a seat would
    keep someone else out of a sold-out date.
    """
    from app.services.events import is_content_admin

    if not is_content_admin(current_user):
        raise problem("forbidden")
    order = db.get(EventOrder, order_id)
    if order is None:
        raise problem("order_not_found")
    occ = db.get(EventOccurrence, order.occurrence_id)
    event = db.get(Event, occ.event_id) if occ else None
    if occ is None or event is None:
        raise problem("event_not_found")
    from app.core.authz import assert_same_city

    assert_same_city(current_user, event.city_id)

    result = refund_order(db, order, reason=reason, partner_caused=partner_caused)
    if result["error"]:
        raise problem("refund_failed", str(result["error"]))

    if order.participant_id:
        participant = db.get(EventParticipant, order.participant_id)
        if participant is not None and participant.status == "registered":
            participant.status = "cancelled"
    record_audit(
        db,
        admin_user_id=current_user.id,
        action="order_refunded",
        entity_type="event_order",
        entity_id=order.id,
        meta={
            "amount_cents": order.amount_cents,
            "reason": reason,
            "partner_caused": partner_caused,
        },
    )
    db.flush()
    return result


def refund_orders_for_occurrence(
    db: Session, occurrence_id: uuid.UUID, *, partner_caused: bool = False
) -> list[RefundResult]:
    """Refund every paid order of one occurrence (cancellation / archive sweep, ADR-073);
    `partner_caused` as in `refund_order` (ADR-107)."""
    orders = list(
        db.execute(
            select(EventOrder).where(
                EventOrder.occurrence_id == occurrence_id, EventOrder.status == "paid"
            )
        ).scalars()
    )
    return [
        refund_order(db, o, reason="occurrence_cancelled", partner_caused=partner_caused)
        for o in orders
    ]
