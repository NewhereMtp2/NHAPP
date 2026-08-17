"""Promo code validation + redemption (ADR-025). NewHere owns attribution; the discount
is mirrored as a Stripe coupon (stub: a fake coupon id)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.authz import assert_same_city
from app.core.errors import problem
from app.core.logging import get_logger
from app.core.tenancy import resolve_current_city
from app.models.promo import PromoCode, PromoCodeRedemption
from app.providers.payments import get_payment_provider
from app.schemas.promo import PromoCreate

logger = get_logger("app.promo")

PROMO_KINDS = ("account_signup", "event_payment", "offer_redemption")
DISCOUNT_TYPES = ("percent", "amount")


def validate_promo(
    db: Session,
    code: str,
    kind: str,
    *,
    event_id: uuid.UUID | None = None,
    offer_id: uuid.UUID | None = None,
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
    if kind == "offer_redemption" and promo.offer_id is not None and promo.offer_id != offer_id:
        raise problem("promo_invalid", "Promo not valid for this service or product.")
    return promo


def create_promo(db: Session, current_user: CurrentUser, data: PromoCreate) -> PromoCode:
    """Create a NewHere promo and mirror it as a Stripe coupon (ADR-025).

    The coupon is created first; only then is the promo activated — a failed mirror leaves the
    promo `disabled` and raises, so an un-mirrored promo is never usable.
    """
    if data.kind not in PROMO_KINDS:
        raise problem("validation_error", "Unknown promo kind.")
    if data.discount_type not in DISCOUNT_TYPES:
        raise problem("validation_error", "discount_type must be percent|amount.")
    if data.discount_type == "amount" and not data.currency:
        raise problem("validation_error", "currency is required for an amount discount.")
    if db.execute(select(PromoCode).where(PromoCode.code == data.code)).scalar_one_or_none():
        raise problem("validation_error", "A promo with this code already exists.")

    city_id = data.city_id or resolve_current_city(db).id
    assert_same_city(current_user, city_id)

    promo = PromoCode(
        code=data.code,
        kind=data.kind,
        city_id=city_id,
        discount_type=data.discount_type,
        discount_value=data.discount_value,
        currency=data.currency,
        event_id=data.event_id,
        max_uses=data.max_uses,
        valid_from=data.valid_from,
        valid_until=data.valid_until,
        status="disabled",
        created_by=current_user.id,
    )
    db.add(promo)
    db.flush()
    _mirror_and_activate(db, promo)
    return promo


def _mirror_and_activate(db: Session, promo: PromoCode) -> None:
    """Mirror the promo to a Stripe coupon BEFORE activating (ADR-025): a failed mirror leaves
    the promo `disabled` and raises, so an un-mirrored promo is never usable.

    An `offer_redemption` coupon is the exception: the benefit is granted in the partner's own
    shop, never through Stripe, so there is nothing to mirror (ADR-085)."""
    if promo.kind == "offer_redemption":
        promo.status = "active"
        db.flush()
        logger.info(
            "promo_created",
            extra={
                "extra_fields": {
                    "code": promo.code,
                    "kind": promo.kind,
                    "offer_id": str(promo.offer_id),
                    "owner_partner_id": str(promo.owner_partner_id),
                }
            },
        )
        return
    coupon_id = get_payment_provider().create_coupon(
        name=promo.code,
        percent_off=promo.discount_value if promo.discount_type == "percent" else None,
        amount_off_cents=promo.discount_value if promo.discount_type == "amount" else None,
        currency=promo.currency,
        max_redemptions=promo.max_uses,
    )
    promo.stripe_coupon_id = coupon_id
    promo.status = "active"
    db.flush()
    logger.info(
        "promo_created",
        extra={
            "extra_fields": {
                "code": promo.code,
                "kind": promo.kind,
                "coupon": coupon_id,
                "owner_partner_id": str(promo.owner_partner_id),
            }
        },
    )


def create_partner_promo(
    db: Session,
    current_user: CurrentUser,
    *,
    partner_id: uuid.UUID,
    code: str,
    kind: str = "account_signup",
    discount_type: str = "percent",
    discount_value: int,
    currency: str | None = None,
    event_id: uuid.UUID | None = None,
    offer_id: uuid.UUID | None = None,
    max_uses: int | None = None,
    valid_until: datetime | None = None,
) -> PromoCode:
    """A partner creates a discount they own (ADR-025, partner.md):
    - `account_signup`: a subscription discount, **single-use** (max_uses forced to 1).
    - `event_payment`: a % or fixed discount scoped to one of the partner's own **paid** events,
      with a manageable `max_uses` (number of redeems).
    Ownership is by org membership; the city derives from the partner."""
    from app.models.event import Event
    from app.models.offer import Offer
    from app.models.organization import Partner
    from app.services.partner import managed_partner_ids

    if partner_id not in managed_partner_ids(db, current_user.id) and not current_user.has_role(
        "admin", "super_admin"
    ):
        raise problem("forbidden", "Not a member of this partner.")
    partner = db.get(Partner, partner_id)
    if partner is None:
        raise problem("partner_not_found")
    if kind not in PROMO_KINDS:
        raise problem("validation_error", "Unknown promo kind.")
    if discount_type not in DISCOUNT_TYPES:
        raise problem("validation_error", "discount_type must be percent|amount.")
    if discount_type == "percent" and not 0 <= discount_value <= 100:
        raise problem("validation_error", "percent discount must be 0-100.")
    if discount_type == "amount" and not currency:
        raise problem("validation_error", "currency is required for an amount discount.")
    if db.execute(select(PromoCode).where(PromoCode.code == code)).scalar_one_or_none():
        raise problem("validation_error", "A promo with this code already exists.")

    if kind == "account_signup":
        # Subscription coupons are single-use (partner.md "une seule utilisation par coupon").
        event_id = None
        offer_id = None
        max_uses = 1
    elif kind == "offer_redemption":
        # A code the partner hands out for one of their own services/products (ADR-085). The
        # benefit itself lives on the offer; the code is what makes it *limited* — which is the
        # whole reason a partner wants one rather than a discount open to every member.
        offer = db.get(Offer, offer_id) if offer_id else None
        if offer is None or offer.partner_id != partner_id:
            raise problem("offer_not_found", "Service or product not found for this partner.")
        event_id = None
    else:  # event_payment: scope to one of the partner's own paid events
        event = db.get(Event, event_id) if event_id else None
        if event is None or event.partner_id != partner_id:
            raise problem("event_not_found", "Event not found for this partner.")
        if event.is_free:
            raise problem("event_not_free", "A coupon only applies to a paid event.")
        offer_id = None

    promo = PromoCode(
        code=code,
        kind=kind,
        owner_partner_id=partner_id,
        city_id=partner.city_id,
        discount_type=discount_type,
        discount_value=discount_value,
        currency=currency,
        event_id=event_id,
        offer_id=offer_id,
        max_uses=max_uses,
        valid_until=valid_until,
        status="disabled",
        created_by=current_user.id,
    )
    db.add(promo)
    db.flush()
    _mirror_and_activate(db, promo)
    return promo


def list_partner_promos(db: Session, partner_ids: set[uuid.UUID]) -> list[PromoCode]:
    """Promo codes owned by any of the given partners (the partner self-service surface)."""
    if not partner_ids:
        return []
    return list(
        db.execute(
            select(PromoCode)
            .where(PromoCode.owner_partner_id.in_(partner_ids))
            .order_by(PromoCode.created_at.desc())
        ).scalars()
    )


def disable_promo(db: Session, current_user: CurrentUser, promo_id: uuid.UUID) -> PromoCode:
    promo = db.get(PromoCode, promo_id)
    if promo is None:
        raise problem("promo_invalid", "Promo not found.")
    assert_same_city(current_user, promo.city_id)
    if promo.stripe_coupon_id:
        get_payment_provider().delete_coupon(promo.stripe_coupon_id)
    promo.status = "disabled"
    db.flush()
    return promo


def record_redemption(
    db: Session,
    promo: PromoCode,
    *,
    user_id: uuid.UUID | None = None,
    subscription_id: uuid.UUID | None = None,
    event_order_id: uuid.UUID | None = None,
    offer_redemption_id: uuid.UUID | None = None,
) -> PromoCodeRedemption:
    promo.used_count += 1
    redemption = PromoCodeRedemption(
        promo_code_id=promo.id,
        user_id=user_id,
        subscription_id=subscription_id,
        event_order_id=event_order_id,
        offer_redemption_id=offer_redemption_id,
    )
    db.add(redemption)
    db.flush()
    return redemption
