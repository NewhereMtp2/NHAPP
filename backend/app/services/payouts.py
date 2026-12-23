"""Partner payouts, 7 days after the event (lot D3, ADR-108).

Partner sales are destination charges (ADR-106): each ticket's net (amount paid minus New Here's
application fee) lands on the partner's Stripe balance, which is on **manual payouts** (ADR-105).
A daily job releases it to the partner's bank once the date has been over for
`payout_delay_days` (ADR-104), so a cancelled or disputed event can still be refunded from funds
that haven't left.

One payout per partner per run, covering every paid, unrefunded, not-yet-paid-out sale whose
occurrence ended long enough ago. Safe to re-run:

- orders already linked to a payout are never counted again;
- the Stripe call carries an idempotency key derived from the exact set of orders, so a run that
  crashed after Stripe accepted the payout re-sends the same key and gets the same payout back;
- a partner whose available balance doesn't cover the amount yet (Stripe makes card funds
  available after a few days) is skipped and retried on the next run.

A payout Stripe reports as failed or canceled (`payout.failed` / `payout.canceled`, Connect
webhook) returns the money to the partner's balance: its orders are unlinked so the next run pays
them again.

Refunds are netted out. A refund of a partner sale takes the money back from the partner's
Stripe balance (reverse transfer), so the next payout deducts what it took beyond what was still
there for that sale:

- refunded before being paid out: nothing if New Here gave its fee back (the sale's net was
  never counted); New Here's fee if the partner caused it (ADR-107) — the partner bears it;
- refunded after being paid out: the sale's net, plus New Here's fee if the partner caused it.

Each refund is netted once (`refund_payout_id`). When the deductions exceed what is due, nothing
is paid and they carry over to the next run.
"""

from __future__ import annotations

import hashlib
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.logging import get_logger
from app.models.event import EventOccurrence
from app.models.organization import Partner
from app.models.payment import EventOrder, PartnerPayout
from app.providers.payments import get_payment_provider

logger = get_logger("app.payouts")


def _due_orders(db: Session, now: datetime) -> list[EventOrder]:
    cutoff = now - timedelta(days=get_settings().payout_delay_days)
    ended_at = func.coalesce(EventOccurrence.end_at, EventOccurrence.start_at)
    return list(
        db.execute(
            select(EventOrder)
            .join(EventOccurrence, EventOccurrence.id == EventOrder.occurrence_id)
            .where(
                EventOrder.status == "paid",
                EventOrder.stripe_account_id.is_not(None),
                EventOrder.payout_id.is_(None),
                ended_at <= cutoff,
            )
            .order_by(EventOrder.created_at)
        ).scalars()
    )


def _net(order: EventOrder) -> int:
    return order.amount_cents - (order.application_fee_cents or 0)


def _refund_debits(db: Session, account_id: str) -> list[EventOrder]:
    return list(
        db.execute(
            select(EventOrder).where(
                EventOrder.status == "refunded",
                EventOrder.stripe_account_id == account_id,
                EventOrder.refund_payout_id.is_(None),
            )
        ).scalars()
    )


def _debit(order: EventOrder) -> int:
    """What the refund took from the partner's balance beyond what was left there for the sale."""
    kept = (order.application_fee_cents or 0) if order.application_fee_kept else 0
    return (_net(order) if order.payout_id is not None else 0) + kept


def run_due_payouts(db: Session, now: datetime | None = None) -> dict[str, Any]:
    """Pay each partner the net of its sales whose date ended `payout_delay_days` ago or more.
    Returns a recap: payouts made, partners skipped (with why), amounts."""
    now = now or datetime.now(UTC)
    # Pay the trued-up net: the Stripe fee given back to the partner must be settled first.
    from app.services.payment_fees import settle_pending_fees

    settle_pending_fees(db)
    by_account: dict[str, list[EventOrder]] = {}
    for order in _due_orders(db, now):
        by_account.setdefault(str(order.stripe_account_id), []).append(order)

    provider = get_payment_provider()
    paid: list[dict[str, Any]] = []
    skipped: list[dict[str, Any]] = []
    for account_id, orders in by_account.items():
        partner = db.scalar(select(Partner).where(Partner.stripe_account_id == account_id))
        currency = orders[0].currency or "eur"
        orders = [o for o in orders if o.currency == currency]
        refunds = [o for o in _refund_debits(db, account_id) if o.currency == currency]
        amount = sum(_net(o) for o in orders) - sum(_debit(o) for o in refunds)
        why = None
        if partner is None:
            why = "partner_not_found"
        elif not partner.stripe_payouts_enabled:
            why = "payouts_not_enabled"
        elif amount <= 0:
            why = "nothing_to_pay"
        else:
            try:
                if provider.available_balance(account_id, currency) < amount:
                    why = "insufficient_available_balance"
            except Exception as exc:  # provider error → retried next run
                why = f"provider_error: {exc}"
        if why or partner is None:
            skipped.append({"stripe_account_id": account_id, "amount_cents": amount, "reason": why})
            continue

        # Same orders → same key, so a crashed run can't pay twice; the partner's count of failed
        # payouts is part of it, so re-paying after a failure is a new payout, not the old one.
        failures = db.scalar(
            select(func.count())
            .select_from(PartnerPayout)
            .where(
                PartnerPayout.partner_id == partner.id,
                PartnerPayout.status.in_(("failed", "canceled")),
            )
        )
        ids = ",".join(sorted(str(o.id) for o in orders + refunds))
        key = hashlib.sha256(f"{ids}|{failures}".encode()).hexdigest()
        try:
            stripe_payout_id = provider.create_payout(
                account_id,
                amount_cents=amount,
                currency=currency,
                idempotency_key=f"newhere-payout-{key[:40]}",
                metadata={"newhere_partner_id": str(partner.id), "orders": str(len(orders))},
            )
        except Exception as exc:  # the orders stay unlinked → retried next run
            logger.warning(
                "payout_failed",
                extra={"extra_fields": {"partner_id": str(partner.id), "error": str(exc)}},
            )
            skipped.append(
                {"stripe_account_id": account_id, "amount_cents": amount, "reason": str(exc)}
            )
            continue

        payout = PartnerPayout(
            partner_id=partner.id,
            city_id=partner.city_id,
            stripe_account_id=account_id,
            stripe_payout_id=stripe_payout_id,
            amount_cents=amount,
            currency=currency,
            order_count=len(orders),
            status="pending",
        )
        db.add(payout)
        db.flush()
        for o in orders:
            o.payout_id = payout.id
        for o in refunds:
            o.refund_payout_id = payout.id
        db.flush()
        paid.append(
            {
                "partner_id": str(partner.id),
                "payout_id": str(payout.id),
                "stripe_payout_id": stripe_payout_id,
                "amount_cents": amount,
                "orders": len(orders),
                "refunds_deducted": len(refunds),
            }
        )
        logger.info("partner_payout_created", extra={"extra_fields": paid[-1]})
    return {"paid": paid, "skipped": skipped}


def handle_payout_event(db: Session, event_type: str, obj: dict) -> None:
    """Connect webhook `payout.paid` / `payout.failed` / `payout.canceled` → mirror the status.
    A failed or canceled payout gives the money back to the partner's balance, so its orders are
    unlinked and paid again by the next run. Replays set the same values."""
    payout = db.scalar(select(PartnerPayout).where(PartnerPayout.stripe_payout_id == obj.get("id")))
    if payout is None:
        return
    status = event_type.removeprefix("payout.")
    if status not in ("paid", "failed", "canceled"):
        return
    payout.status = status
    if status in ("failed", "canceled"):
        payout.failure_message = obj.get("failure_message") or obj.get("failure_code")
        db.execute(
            update(EventOrder).where(EventOrder.payout_id == payout.id).values(payout_id=None)
        )
        db.execute(
            update(EventOrder)
            .where(EventOrder.refund_payout_id == payout.id)
            .values(refund_payout_id=None)
        )
    db.flush()


def partner_payouts(db: Session, partner_id: uuid.UUID) -> list[PartnerPayout]:
    return list(
        db.execute(
            select(PartnerPayout)
            .where(PartnerPayout.partner_id == partner_id)
            .order_by(PartnerPayout.created_at.desc())
        ).scalars()
    )
