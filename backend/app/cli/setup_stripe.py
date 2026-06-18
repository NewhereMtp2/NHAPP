"""Idempotently create the Stripe subscription Prices (ADR-066/058).

Run: `python -m app.cli.setup_stripe` (or `make stripe-prices`).

Creates (or reuses, matched by lookup_key) the recurring Prices for the monthly + 6-month plans
under one shared Product, then prints the ids to paste into `backend/.env`
(STRIPE_PRICE_MONTHLY / STRIPE_PRICE_SEMIANNUAL). Safe to re-run — existing Prices are reused.

Amounts are TTC; VAT is applied at checkout via a manual Tax Rate (ADR-058), not here. In stub
mode (PAYMENT_MODE unset) it prints deterministic fake ids and makes no network call.
"""

from __future__ import annotations

from app.core.config import get_settings
from app.providers.payments import PriceSpec, get_payment_provider
from app.services.subscriptions import (
    SUBSCRIPTION_CURRENCY,
    SUBSCRIPTION_PLANS,
    SUBSCRIPTION_PRODUCT_NAME,
)


def main() -> None:
    settings = get_settings()
    mode = "real" if settings.payment_is_real else "stub"
    specs = [
        PriceSpec(
            lookup_key=plan["lookup_key"],
            unit_amount=plan["amount_cents"],
            currency=SUBSCRIPTION_CURRENCY,
            interval=plan["interval"],
            interval_count=plan["interval_count"],
        )
        for plan in SUBSCRIPTION_PLANS.values()
    ]
    ids = get_payment_provider().ensure_prices(product_name=SUBSCRIPTION_PRODUCT_NAME, specs=specs)
    monthly = ids[SUBSCRIPTION_PLANS["monthly"]["lookup_key"]]
    semiannual = ids[SUBSCRIPTION_PLANS["semiannual"]["lookup_key"]]

    print(f"# Stripe subscription prices ({mode} mode) — paste into backend/.env:")
    print(f"STRIPE_PRICE_MONTHLY={monthly}")
    print(f"STRIPE_PRICE_SEMIANNUAL={semiannual}")
    if mode == "stub":
        print("# (stub mode: fake ids, no Stripe call — set PAYMENT_MODE=real for real Prices)")


if __name__ == "__main__":
    main()
