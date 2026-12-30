"""Subscription lifecycle + the active-subscription check used by the access gate.

Subscriptions gate the whole app (ADR-016); no free tier/trial. Monthly or 6-month plan.
In stub mode the dev webhook simulator activates the subscription.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import problem
from app.core.logging import get_logger
from app.models.subscription import Subscription
from app.models.user import User
from app.providers.payments import CheckoutIntent, CheckoutSession, get_payment_provider
from app.services.promo import record_redemption, validate_promo

logger = get_logger("app.subscriptions")
PLAN_DURATIONS = {"monthly": timedelta(days=30), "semiannual": timedelta(days=182)}

# Subscription plan catalog (ADR-016/066). Amounts are TTC — VAT is applied at checkout via a
# manual Stripe Tax Rate (inclusive), ADR-058, so these are the prices the member pays. The
# 6-month plan: 45,99 € TTC (live price, 2026-12-30). The lookup_key keys the idempotent Stripe
# Price creation (`make stripe-prices`); the resulting ids go into STRIPE_PRICE_MONTHLY/SEMIANNUAL.
_MONTHLY_CENTS = 999  # 9,99 € TTC
SUBSCRIPTION_CURRENCY = "eur"
SUBSCRIPTION_PRODUCT_NAME = "NewHere — Abonnement"
SUBSCRIPTION_PLANS: dict[str, dict] = {
    "monthly": {
        "lookup_key": "newhere_sub_monthly",
        "amount_cents": _MONTHLY_CENTS,
        "interval": "month",
        "interval_count": 1,
    },
    "semiannual": {
        # New key: the old one holds the previous 47,95 € price, which must not be reused.
        "lookup_key": "newhere_sub_semiannual_4599",
        "amount_cents": 4599,  # 45,99 € TTC
        "interval": "month",
        "interval_count": 6,
    },
}


def get_active_subscription(
    db: Session, user_id: uuid.UUID, *, now: datetime | None = None
) -> Subscription | None:
    """The user's currently-valid subscription, or None.

    A subscription stays valid through its paid period even once cancellation is requested
    (cancel-at-period-end, ADR-059): the gate only lapses when `current_period_end` passes.
    """
    now = now or datetime.now(UTC)
    sub = db.execute(
        select(Subscription)
        .where(Subscription.user_id == user_id, Subscription.status == "active")
        .order_by(Subscription.created_at.desc())
        .limit(1)
    ).scalar_one_or_none()
    if sub is None:
        return None
    if sub.current_period_end is None or sub.current_period_end > now:
        return sub
    return None


def has_active_subscription(
    db: Session, user_id: uuid.UUID, *, now: datetime | None = None
) -> bool:
    return get_active_subscription(db, user_id, now=now) is not None


def effective_status(sub: Subscription, *, now: datetime | None = None) -> str:
    """What the subscription *is*, as opposed to what its column last recorded (ADR-081).

    `status='active'` with a `current_period_end` in the past is a row nobody has swept yet —
    the gate already treats it as over, but the back-office was reading the column raw and
    showing "active" next to a date three weeks old. Adds `expired` and `cancelling` on top of
    the stored `incomplete | active | canceled`."""
    now = now or datetime.now(UTC)
    if sub.status != "active":
        return sub.status
    if sub.current_period_end is not None and sub.current_period_end <= now:
        return "expired"
    return "cancelling" if sub.cancel_at_period_end else "active"


def lapse_expired_subscriptions(db: Session, *, now: datetime | None = None) -> int:
    """Close out subscriptions whose paid period has run out. Idempotent; returns the count.

    In real mode Stripe sends `customer.subscription.deleted` and `mark_subscription_ended`
    handles it — but nothing ever did in stub mode, so staging accumulated rows reading
    "active" with long-past periods. Run on a timer (ADR-081)."""
    now = now or datetime.now(UTC)
    rows = list(
        db.execute(
            select(Subscription).where(
                Subscription.status == "active",
                Subscription.current_period_end.is_not(None),
                Subscription.current_period_end <= now,
            )
        ).scalars()
    )
    for sub in rows:
        sub.status = "canceled"
        if sub.canceled_at is None:
            sub.canceled_at = sub.current_period_end
    if rows:
        db.flush()
        logger.info("subscriptions_lapsed", extra={"extra_fields": {"count": len(rows)}})
    return len(rows)


def resume_subscription(
    db: Session, user_id: uuid.UUID, *, now: datetime | None = None
) -> Subscription:
    """Undo a cancel-at-period-end while the period is still running (ADR-081).

    The alternative — letting someone "resubscribe" during their paid period — would open a
    second Stripe subscription alongside the first and bill them twice."""
    now = now or datetime.now(UTC)
    sub = get_active_subscription(db, user_id, now=now)
    if sub is None:
        raise problem("no_active_subscription")
    if not sub.cancel_at_period_end:
        return sub  # nothing scheduled to end — idempotent
    if sub.stripe_subscription_id:
        get_payment_provider().resume_subscription(sub.stripe_subscription_id)
    sub.cancel_at_period_end = False
    sub.canceled_at = None
    db.flush()
    logger.info(
        "subscription_resumed",
        extra={"extra_fields": {"user_id": str(user_id), "subscription_id": str(sub.id)}},
    )
    return sub


def get_latest_subscription(db: Session, user_id: uuid.UUID) -> Subscription | None:
    """The user's most recent subscription row, whatever its status (for the account view)."""
    return db.execute(
        select(Subscription)
        .where(Subscription.user_id == user_id)
        .order_by(Subscription.created_at.desc())
        .limit(1)
    ).scalar_one_or_none()


def cancel_subscription(
    db: Session, user_id: uuid.UUID, *, now: datetime | None = None
) -> Subscription:
    """Cancel at period end (ADR-059): keep access until current_period_end, then no renewal.

    Idempotent: re-cancelling an already-cancelled subscription is a no-op. Raises
    `no_active_subscription` if the user has nothing to cancel.
    """
    now = now or datetime.now(UTC)
    sub = get_active_subscription(db, user_id, now=now)
    if sub is None:
        raise problem("no_active_subscription")
    if sub.cancel_at_period_end:
        return sub  # already scheduled to end — idempotent
    if sub.stripe_subscription_id:
        get_payment_provider().cancel_subscription(sub.stripe_subscription_id, at_period_end=True)
    sub.cancel_at_period_end = True
    sub.canceled_at = now
    db.flush()
    logger.info(
        "subscription_cancel_requested",
        extra={
            "extra_fields": {
                "user_id": str(user_id),
                "subscription_id": str(sub.id),
                "current_period_end": sub.current_period_end.isoformat()
                if sub.current_period_end
                else None,
            }
        },
    )
    return sub


def mark_subscription_ended(
    db: Session, stripe_subscription_id: str, *, now: datetime | None = None
) -> Subscription | None:
    """Terminal transition when the paid period ends (Stripe customer.subscription.deleted).

    Sets status='canceled'. Returns the row, or None if no subscription matches (a no-op).
    """
    now = now or datetime.now(UTC)
    sub = db.execute(
        select(Subscription)
        .where(Subscription.stripe_subscription_id == stripe_subscription_id)
        .order_by(Subscription.created_at.desc())
        .limit(1)
    ).scalar_one_or_none()
    if sub is None:
        return None
    sub.status = "canceled"
    if sub.canceled_at is None:
        sub.canceled_at = now
    db.flush()
    logger.info(
        "subscription_ended",
        extra={"extra_fields": {"subscription_id": str(sub.id), "user_id": str(sub.user_id)}},
    )
    return sub


def create_subscription_checkout(
    db: Session, user_id: uuid.UUID, plan: str, promo_code: str | None
) -> tuple[Subscription, CheckoutSession]:
    if plan not in PLAN_DURATIONS:
        raise problem("invalid_plan")
    # One live subscription per account (ADR-081). Nothing used to stop a paying member from
    # starting a second checkout, which on real Stripe means two subscriptions and two charges.
    # Someone inside a cancelled-at-period-end window resumes rather than buys again.
    live = get_active_subscription(db, user_id)
    if live is not None:
        raise problem(
            "subscription_already_active",
            "This account already has a running subscription."
            + (" Resume it instead of subscribing again." if live.cancel_at_period_end else ""),
        )
    promo = validate_promo(db, promo_code, "account_signup") if promo_code else None

    sub = Subscription(user_id=user_id, plan=plan, status="incomplete")
    db.add(sub)
    db.flush()

    settings = get_settings()
    user = db.get(User, user_id)
    price_id = (
        settings.stripe_price_monthly if plan == "monthly" else settings.stripe_price_semiannual
    )
    # The promo coupon is applied by Stripe (no local pre-discount on a subscription, ADR-025).
    session = get_payment_provider().create_checkout_session(
        CheckoutIntent(
            mode="subscription",
            reference=str(sub.id),
            success_url=f"{settings.app_url}/app?checkout=success",
            cancel_url=f"{settings.app_url}/app?checkout=cancelled",
            price_id=price_id or None,
            customer_email=user.email if user else None,
            stripe_coupon_id=promo.stripe_coupon_id if promo else None,
            tax_rate_id=settings.stripe_tax_rate_id or None,
        )
    )
    sub.stripe_subscription_id = session.session_id
    if promo is not None:
        record_redemption(db, promo, user_id=user_id, subscription_id=sub.id)
    db.flush()
    logger.info(
        "subscription_checkout_created",
        extra={
            "extra_fields": {"user_id": str(user_id), "plan": plan, "subscription_id": str(sub.id)}
        },
    )
    return sub, session


def complete_subscription(
    db: Session, subscription_id: uuid.UUID, *, now: datetime | None = None
) -> Subscription:
    """Stub webhook: flip the subscription to active over its plan period."""
    now = now or datetime.now(UTC)
    sub = db.get(Subscription, subscription_id)
    if sub is None:
        raise problem("subscription_not_found")
    was_active = sub.status == "active"
    sub.status = "active"
    sub.current_period_start = now
    sub.current_period_end = now + PLAN_DURATIONS[sub.plan]
    db.flush()
    logger.info(
        "subscription_activated",
        extra={
            "extra_fields": {
                "user_id": str(sub.user_id),
                "plan": sub.plan,
                "subscription_id": str(sub.id),
            }
        },
    )
    # Confirm only on the transition to active, so webhook retries don't re-email. Best-effort.
    if not was_active:
        try:
            from app.services.notifications import notify_subscription_confirmation

            notify_subscription_confirmation(
                db, user_id=sub.user_id, plan=sub.plan, period_end=sub.current_period_end
            )
        except Exception:  # never fail the (idempotent) webhook on a notification error
            logger.warning("subscription_confirmation_failed", exc_info=True)
    return sub
