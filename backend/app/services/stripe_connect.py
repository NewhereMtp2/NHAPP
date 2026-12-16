"""Partners' Stripe Connect accounts (ADR-105, lot D1).

A partner opens a Stripe Express account from their space: the server creates the account (once)
and a one-time Stripe-hosted onboarding link; Stripe collects identity, business and bank details
and sends the partner back to the app. We mirror the account's flags on `partners` — from the
`account.updated` Connect webhook, or a manual refresh on return — and derive a status:

- none        no account yet
- pending     account created, onboarding not finished
- active      can take payments (charges_enabled)
- restricted  Stripe disabled it or needs more information

When `stripe_connect_required` is on (lot D2), a paid partner event can't be published until the
partner is active.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.config import get_settings
from app.core.errors import problem
from app.core.logging import get_logger
from app.models.organization import Partner
from app.providers.payments import ConnectedAccount, account_from_stripe, get_payment_provider

logger = get_logger("app.stripe_connect")

FEES_PAYERS = ("partner", "newhere")


def status_of(partner: Partner) -> str:
    if not partner.stripe_account_id:
        return "none"
    if partner.stripe_charges_enabled:
        return "active"
    if partner.stripe_disabled_reason or partner.stripe_details_submitted:
        return "restricted"
    return "pending"


def commission_rate(partner: Partner) -> float:
    """The partner's commission: its override, else 10 % when it bears the Stripe fees and 15 %
    when NewHere does (ADR-104)."""
    if partner.commission_rate_pct is not None:
        return partner.commission_rate_pct
    s = get_settings()
    if partner.stripe_fees_payer == "newhere":
        return s.commission_rate_newhere_fees_pct
    return s.commission_rate_pct


def summary(partner: Partner) -> dict:
    return {
        "partner_id": partner.id,
        "status": status_of(partner),
        "charges_enabled": partner.stripe_charges_enabled,
        "payouts_enabled": partner.stripe_payouts_enabled,
        "disabled_reason": partner.stripe_disabled_reason,
        "fees_payer": partner.stripe_fees_payer,
        "commission_rate_pct": commission_rate(partner),
        "payout_delay_days": get_settings().payout_delay_days,
        "billing_missing": _billing_missing(partner),
    }


def _billing_missing(partner: Partner) -> list[str]:
    from app.services.commission_invoices import billing_missing

    return billing_missing(partner)


def _apply(partner: Partner, account: ConnectedAccount) -> None:
    before = status_of(partner)
    partner.stripe_charges_enabled = account.charges_enabled
    partner.stripe_payouts_enabled = account.payouts_enabled
    partner.stripe_details_submitted = account.details_submitted
    partner.stripe_disabled_reason = account.disabled_reason
    after = status_of(partner)
    if before != after:
        logger.info(
            "partner_stripe_status",
            extra={"extra_fields": {"partner_id": str(partner.id), "from": before, "to": after}},
        )


def start_onboarding(db: Session, user: CurrentUser, partner_id: uuid.UUID) -> str:
    """Create the partner's Express account if needed; return a fresh onboarding link."""
    from app.services.partner import get_managed_partner

    partner = get_managed_partner(db, user, partner_id)
    provider = get_payment_provider()
    if not partner.stripe_account_id:
        partner.stripe_account_id = provider.create_connected_account(
            email=partner.contact_email or user.email, partner_id=str(partner.id)
        )
        db.flush()
    base = get_settings().app_url.rstrip("/")
    return provider.create_account_link(
        partner.stripe_account_id,
        refresh_url=f"{base}/partner/payments?stripe=refresh",
        return_url=f"{base}/partner/payments?stripe=return",
    )


def refresh(db: Session, user: CurrentUser, partner_id: uuid.UUID) -> Partner:
    """Re-read the account from Stripe (on return from onboarding: the webhook may lag)."""
    from app.services.partner import get_managed_partner

    partner = get_managed_partner(db, user, partner_id)
    if partner.stripe_account_id:
        _apply(partner, get_payment_provider().retrieve_account(partner.stripe_account_id))
        db.flush()
    return partner


def get_status(db: Session, user: CurrentUser, partner_id: uuid.UUID) -> Partner:
    from app.services.partner import get_managed_partner

    return get_managed_partner(db, user, partner_id)


def set_terms(
    db: Session,
    admin: CurrentUser,
    partner_id: uuid.UUID,
    *,
    fees_payer: str,
    commission_rate_pct: float | None,
) -> Partner:
    """Admin: who bears the Stripe fees for this partner, and an optional rate override."""
    from app.services.audit import record_audit
    from app.services.partner import get_managed_partner

    partner = get_managed_partner(db, admin, partner_id)
    if fees_payer not in FEES_PAYERS:
        raise problem("validation_error", "fees_payer must be 'partner' or 'newhere'.")
    if commission_rate_pct is not None and not 0 <= commission_rate_pct <= 100:
        raise problem("validation_error", "commission_rate_pct must be between 0 and 100.")
    partner.stripe_fees_payer = fees_payer
    partner.commission_rate_pct = commission_rate_pct
    db.flush()
    record_audit(
        db,
        admin_user_id=admin.id,
        action="partner_payment_terms",
        entity_type="partner",
        entity_id=partner.id,
        meta={"fees_payer": fees_payer, "commission_rate_pct": commission_rate_pct},
    )
    return partner


def handle_connect_event(db: Session, event: Any) -> None:
    """Connect webhook: `account.updated` → mirror the flags (replays are harmless: it sets the
    same values). A `checkout.session.completed` delivered here is finalized through the platform
    handler (deduped by event id); partner sales are destination charges (ADR-106), so in practice
    they arrive on the platform endpoint."""
    if str(event["type"]) == "checkout.session.completed":
        from app.services.stripe_webhook import handle_event

        handle_event(db, event)
        return
    if str(event["type"]).startswith("payout."):
        from app.services.payouts import handle_payout_event

        obj = event["data"]["object"]
        handle_payout_event(
            db, str(event["type"]), obj.to_dict() if hasattr(obj, "to_dict") else obj
        )
        return
    if str(event["type"]) != "account.updated":
        return
    obj = event["data"]["object"]
    account = account_from_stripe(obj.to_dict() if hasattr(obj, "to_dict") else obj)
    partner = db.scalar(select(Partner).where(Partner.stripe_account_id == account.account_id))
    if partner is None:
        return
    _apply(partner, account)
    db.flush()


def can_take_payments(partner: Partner | None) -> bool:
    return partner is not None and partner.stripe_charges_enabled


# Explicit VAT rates an event can carry (offer wizard, ADR-102). "none"/"exonere"/unset → no VAT
# is deducted, so the commission base is the amount paid.
_VAT_PCT = {"20": 20.0, "10": 10.0, "5.5": 5.5}


def commission_cents(partner: Partner, vat_rate: str | None, amount_cents: int) -> int:
    """New Here's commission on one sale (lot D2, ADR-104/106): the partner's rate applied to the
    HT amount (HT = TTC unless the event states an explicit VAT rate)."""
    vat = _VAT_PCT.get(vat_rate or "", 0.0)
    ht = amount_cents / (1 + vat / 100)
    return round(ht * commission_rate(partner) / 100)


def stripe_fee_cap_cents(amount_cents: int) -> int:
    """The most Stripe can charge on a card payment here (non-EEA card rate, configurable). Held
    at payment time, then trued up to the actual fee (ADR-110)."""
    s = get_settings()
    return round(amount_cents * s.stripe_fee_cap_pct / 100) + s.stripe_fee_cap_fixed_cents


def fee_total(commission: int, payment_fee: int) -> tuple[int, int]:
    """(VAT, TTC total) of New Here's fee: commission + payment fee, HT, + VAT (ADR-109)."""
    ht = commission + payment_fee
    vat = round(ht * get_settings().commission_vat_pct / 100)
    return vat, ht + vat


@dataclass(frozen=True)
class SaleFee:
    """What New Here keeps on one partner sale (ADR-106/109/110): its commission and the payment
    fee (the Stripe fee cap at payment time, the actual fee once settled), both HT, plus 20 % VAT
    on top; `total_cents` (TTC) is the Stripe application fee."""

    commission_cents: int  # HT
    payment_fee_cents: int  # HT, 0 when New Here bears the Stripe fees
    vat_cents: int
    total_cents: int


def sale_fee(partner: Partner, vat_rate: str | None, amount_cents: int) -> SaleFee:
    """New Here's fee on a partner sale at payment time: commission + the Stripe fee cap (when the
    partner bears the fees, ADR-104/110), HT, with VAT added (ADR-109); never more than the
    amount paid."""
    commission = commission_cents(partner, vat_rate, amount_cents)
    payment_fee = (
        stripe_fee_cap_cents(amount_cents) if partner.stripe_fees_payer != "newhere" else 0
    )
    vat, total = fee_total(commission, payment_fee)
    if total > amount_cents:  # tiny tickets: cap, VAT kept proportional
        ratio = amount_cents / total
        commission, payment_fee = round(commission * ratio), round(payment_fee * ratio)
        vat = amount_cents - commission - payment_fee
        total = amount_cents
    return SaleFee(commission, payment_fee, vat, total)


def sale_routing(db: Session, event: Any, amount_cents: int) -> tuple[str | None, SaleFee | None]:
    """Who a ticket sale is paid out to (lot D2, ADR-106): the partner's connected account (a
    destination charge, New Here keeping its fee as the application fee) when the event belongs
    to a partner whose account can take payments; otherwise New Here alone (first-party events,
    partners not onboarded yet). Returns (connected_account_id, fee)."""
    if event.partner_id is None:
        return None, None
    partner = db.get(Partner, event.partner_id)
    if partner is None or not partner.stripe_account_id or not can_take_payments(partner):
        return None, None
    return partner.stripe_account_id, sale_fee(partner, event.vat_rate, amount_cents)


def require_payments_ready(db: Session, event: Any) -> None:
    """Gate a paid partner event going live (lot D2 switch)."""
    if not get_settings().stripe_connect_required or event.partner_id is None:
        return
    paid = (event.price_cents or 0) > 0 and (event.payment_mode or "app") == "app"
    if paid and not can_take_payments(db.get(Partner, event.partner_id)):
        raise problem("partner_payments_not_ready")
