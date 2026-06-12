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


def has_active_subscription(
    db: Session, user_id: uuid.UUID, *, now: datetime | None = None
) -> bool:
    now = now or datetime.now(UTC)
    sub = db.execute(
        select(Subscription)
        .where(Subscription.user_id == user_id, Subscription.status == "active")
        .order_by(Subscription.created_at.desc())
        .limit(1)
    ).scalar_one_or_none()
    if sub is None:
        return False
    return sub.current_period_end is None or sub.current_period_end > now


def create_subscription_checkout(
    db: Session, user_id: uuid.UUID, plan: str, promo_code: str | None
) -> tuple[Subscription, CheckoutSession]:
    if plan not in PLAN_DURATIONS:
        raise problem("invalid_plan")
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
    return sub
