"""True-up of the Stripe fee on partner sales (ADR-110).

On a partner sale (destination charge, ADR-106) Stripe debits its processing fee from New Here,
and New Here's application fee is fixed before the payment — when the actual fee isn't known
(it depends on the buyer's card). So New Here holds a **cap** at payment time (Stripe's dearest
card rate here), and as soon as Stripe reports the actual fee it gives the partner back the
difference — a partial refund of the application fee. Net effect: the partner bears exactly the
Stripe fee, plus New Here's VAT on it (ADR-109); New Here never loses on the fee.

Run right after the payment is confirmed (webhook), and as a catch-up sweep before payouts and
invoices — the fee can be reported late. Idempotent: a settled sale is never trued-up twice, and
the Stripe refund carries an idempotency key per sale.
"""

from __future__ import annotations

from datetime import UTC, datetime

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.logging import get_logger
from app.models.payment import EventOrder
from app.providers.payments import get_payment_provider
from app.services.stripe_connect import fee_total

logger = get_logger("app.payment_fees")


def settle_payment_fee(db: Session, order: EventOrder) -> bool:
    """True the sale's payment fee up to Stripe's actual fee. Returns True once settled (or
    nothing to settle), False when Stripe hasn't reported the fee yet."""
    if order.payment_fee_settled_at is not None or not order.stripe_account_id:
        return True
    if order.status == "refunded" and not order.application_fee_kept:
        order.payment_fee_settled_at = datetime.now(UTC)  # fee already given back in full
        return True
    if not order.payment_fee_cents or order.commission_cents is None:
        order.payment_fee_settled_at = datetime.now(UTC)  # New Here bears the fees / legacy
        return True
    if not order.stripe_payment_intent_id:
        return False

    fees = get_payment_provider().charge_fees(
        order.stripe_payment_intent_id, amount_cents=order.amount_cents
    )
    if fees.stripe_fee_cents is None:
        return False
    held = order.payment_fee_cents
    actual = min(fees.stripe_fee_cents, held)
    if fees.stripe_fee_cents > held:  # above the cap: New Here absorbs the excess
        logger.warning(
            "stripe_fee_above_cap",
            extra={
                "extra_fields": {
                    "order_id": str(order.id),
                    "fee": fees.stripe_fee_cents,
                    "cap": held,
                }
            },
        )
    _, new_total = fee_total(order.commission_cents, actual)
    give_back = (order.application_fee_cents or 0) - new_total
    if give_back > 0:
        if not fees.application_fee_id:
            return False
        get_payment_provider().refund_application_fee(
            fees.application_fee_id,
            amount_cents=give_back,
            idempotency_key=f"newhere-fee-settle-{order.id}",
        )
    order.stripe_fee_cents = fees.stripe_fee_cents
    order.payment_fee_cents = actual
    order.application_fee_cents = new_total
    order.payment_fee_settled_at = datetime.now(UTC)
    db.flush()
    logger.info(
        "payment_fee_settled",
        extra={
            "extra_fields": {
                "order_id": str(order.id),
                "stripe_fee": fees.stripe_fee_cents,
                "given_back": max(give_back, 0),
            }
        },
    )
    return True


def settle_pending_fees(db: Session) -> int:
    """Catch-up sweep: settle every partner sale not settled yet. Returns how many settled.
    Provider errors are logged and retried on the next sweep."""
    orders = db.execute(
        select(EventOrder).where(
            EventOrder.stripe_account_id.is_not(None),
            EventOrder.payment_fee_settled_at.is_(None),
            or_(EventOrder.status == "paid", EventOrder.status == "refunded"),
        )
    ).scalars()
    settled = 0
    for order in orders:
        try:
            if settle_payment_fee(db, order):
                settled += 1
        except Exception as exc:
            logger.warning(
                "payment_fee_settle_failed",
                extra={"extra_fields": {"order_id": str(order.id), "error": str(exc)}},
            )
    db.flush()
    return settled
