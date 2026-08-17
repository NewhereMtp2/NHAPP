"""Promo codes are NewHere-owned with a mirrored Stripe coupon (ADR-025)."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, uuid_pk


class PromoCode(Base, TimestampMixin):
    __tablename__ = "promo_codes"

    id: Mapped[uuid.UUID] = uuid_pk()
    code: Mapped[str] = mapped_column(String, unique=True, index=True)
    # 'account_signup' | 'event_payment' | 'offer_redemption' (ADR-085)
    kind: Mapped[str] = mapped_column(String)
    owner_partner_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("partners.id"), nullable=True
    )
    city_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("cities.id"), nullable=True)
    discount_type: Mapped[str] = mapped_column(String)  # 'percent' | 'amount'
    discount_value: Mapped[int] = mapped_column(Integer)
    currency: Mapped[str | None] = mapped_column(String, nullable=True)
    event_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("events.id"), nullable=True)
    # Scope for an `offer_redemption` coupon: a code the partner hands out for one of their own
    # services/products, capped by `max_uses` (ADR-085).
    offer_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("offers.id"), nullable=True)
    max_uses: Mapped[int | None] = mapped_column(Integer, nullable=True)
    used_count: Mapped[int] = mapped_column(Integer, default=0)
    stripe_coupon_id: Mapped[str | None] = mapped_column(String, nullable=True)
    valid_from: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    valid_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    status: Mapped[str] = mapped_column(String, default="active")  # active | disabled
    created_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"), nullable=True)


class PromoCodeRedemption(Base):
    __tablename__ = "promo_code_redemptions"

    id: Mapped[uuid.UUID] = uuid_pk()
    promo_code_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("promo_codes.id"), index=True)
    user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    subscription_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("subscriptions.id"), nullable=True
    )
    event_order_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("event_orders.id"), nullable=True
    )
    offer_redemption_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("offer_redemptions.id"), nullable=True
    )
    redeemed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
