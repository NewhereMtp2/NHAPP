"""Ticket price computation (ADR-016/017/025/085).

Facial price is on the event, unless an early-bird window is open and cheaper. A subscriber gets
`member_discount_pct` off; an anonymous buyer always pays the facial price (no member discount).
An event_payment promo stacks on top of whatever price applies.
"""

from __future__ import annotations

from datetime import UTC, datetime

from app.models.event import Event
from app.models.promo import PromoCode


def open_tariff(event: Event, *, now: datetime | None = None):  # -> EventTariff | None
    """The cheapest named tariff whose sale window contains `now` (ADR-102), or None."""
    now = now or datetime.now(UTC)
    open_ = [
        t
        for t in (event.tariffs or [])
        if (t.starts_at is None or t.starts_at <= now) and (t.ends_at is None or now < t.ends_at)
    ]
    return min(open_, key=lambda t: t.price_cents) if open_ else None


def facial_price_cents(event: Event, *, now: datetime | None = None) -> int:
    """The public price right now, early-bird included (ADR-085).

    A presale price only applies while its deadline is ahead, and only if it actually is a
    discount — a presale dearer than the standard price is a data-entry mistake, and honouring it
    would silently overcharge the people who booked earliest.
    """
    tariff = open_tariff(event, now=now)
    if tariff is not None:  # named tariffs (ADR-102) supersede the single early-bird
        return tariff.price_cents
    facial = event.price_cents or 0
    presale = event.presale_price_cents
    until = event.presale_until
    if presale is None or until is None:
        return facial
    now = now or datetime.now(UTC)
    if now >= until or presale >= facial:
        return facial
    return presale


def presale_is_open(event: Event, *, now: datetime | None = None) -> bool:
    """Whether the early-bird window is currently what a buyer would pay."""
    return (
        event.presale_price_cents is not None
        and event.presale_until is not None
        and facial_price_cents(event, now=now) == event.presale_price_cents
        and event.presale_price_cents < (event.price_cents or 0)
    )


def apply_member_discount(facial_cents: int, member_discount_pct: int | None) -> int:
    if not member_discount_pct:
        return facial_cents
    return round(facial_cents * (100 - member_discount_pct) / 100)


def member_price_cents(event: Event) -> int | None:
    """What a Premium member would pay right now (ADR-090), or None when there is no member
    benefit. Shown to every member — free-tier ones see it as the Premium saving they miss."""
    if event.is_free or not event.member_discount_pct:
        return None
    return apply_member_discount(facial_price_cents(event), event.member_discount_pct)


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
    facial = facial_price_cents(event)
    base = apply_member_discount(facial, event.member_discount_pct) if is_subscriber else facial
    return apply_promo(base, promo)
