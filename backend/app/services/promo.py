"""Promo code validation + redemption (ADR-025). NewHere owns attribution; the discount
is mirrored as a Stripe coupon (stub: a fake coupon id)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import problem
from app.models.promo import PromoCode, PromoCodeRedemption


def validate_promo(
    db: Session,
    code: str,
    kind: str,
    *,
    event_id: uuid.UUID | None = None,
    now: datetime | None = None,
) -> PromoCode:
    now = now or datetime.now(UTC)
    promo = db.execute(select(PromoCode).where(PromoCode.code == code)).scalar_one_or_none()
    if promo is None or promo.status != "active" or promo.kind != kind:
        raise problem("promo_invalid")
    if promo.valid_from and now < promo.valid_from:
        raise problem("promo_invalid", "Promo not yet valid.")
    if promo.valid_until and now > promo.valid_until:
        raise problem("promo_expired")
    if promo.max_uses is not None and promo.used_count >= promo.max_uses:
        raise problem("promo_exhausted")
    if kind == "event_payment" and promo.event_id is not None and promo.event_id != event_id:
        raise problem("promo_invalid", "Promo not valid for this event.")
    return promo


def record_redemption(
    db: Session,
    promo: PromoCode,
    *,
    user_id: uuid.UUID | None = None,
    subscription_id: uuid.UUID | None = None,
    event_order_id: uuid.UUID | None = None,
) -> PromoCodeRedemption:
    promo.used_count += 1
    redemption = PromoCodeRedemption(
        promo_code_id=promo.id,
        user_id=user_id,
        subscription_id=subscription_id,
        event_order_id=event_order_id,
    )
    db.add(redemption)
    db.flush()
    return redemption
