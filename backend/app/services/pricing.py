"""Ticket price computation (ADR-016/017/025).

Facial price is on the event. A subscriber gets `member_discount_pct` off; an anonymous
buyer always pays the facial price (no member discount). An event_payment promo stacks on
top of whatever price applies.
"""

from __future__ import annotations

from app.models.event import Event
from app.models.promo import PromoCode


def apply_member_discount(facial_cents: int, member_discount_pct: int | None) -> int:
    if not member_discount_pct:
        return facial_cents
    return round(facial_cents * (100 - member_discount_pct) / 100)


def apply_promo(amount_cents: int, promo: PromoCode | None) -> int:
    if promo is None:
        return amount_cents
    if promo.discount_type == "percent":
        amount_cents = round(amount_cents * (100 - promo.discount_value) / 100)
    else:  # amount
        amount_cents = amount_cents - promo.discount_value
    return max(0, amount_cents)


def compute_ticket_amount(
    event: Event, *, is_subscriber: bool, promo: PromoCode | None = None
) -> int:
    """Return the amount to charge in cents for one ticket to this event."""
    facial = event.price_cents or 0
    base = apply_member_discount(facial, event.member_discount_pct) if is_subscriber else facial
    return apply_promo(base, promo)
