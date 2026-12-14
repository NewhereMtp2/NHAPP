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
    }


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
    """Connect webhook: `account.updated` → mirror the flags. Replays are harmless (it sets the
    same values), so no dedupe table is needed."""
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


def require_payments_ready(db: Session, event: Any) -> None:
    """Gate a paid partner event going live (lot D2 switch)."""
    if not get_settings().stripe_connect_required or event.partner_id is None:
        return
    paid = (event.price_cents or 0) > 0 and (event.payment_mode or "app") == "app"
    if paid and not can_take_payments(db.get(Partner, event.partner_id)):
        raise problem("partner_payments_not_ready")
