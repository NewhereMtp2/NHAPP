"""Monthly commission invoices, issued by Stripe Invoicing (ADR-109).

On each partner sale New Here keeps a fee (ADR-106): its commission and the flat payment fee,
both HT, plus 20 % VAT. On the 1st of each month this job invoices every partner for the fees of
its previous month's sales, as one Stripe invoice (two HT lines + VAT), numbered by Stripe in
New Here's continuous sequence and already settled — the fees were kept on each sale — so it is
marked paid out of band.

Which sales: partner sales (`stripe_account_id`) paid during the month, still paid, or refunded
with New Here's fee kept (the partner caused it, ADR-107). A sale refunded with the fee given
back before invoicing is simply not invoiced; one refunded after being invoiced gets a **credit
note** on its invoice at the next run.

A partner whose billing details are incomplete (legal name, address, SIREN, and the VAT number
when VAT-registered) is skipped and retried next run — the recap lists who, so New Here can
chase them. Safe to re-run: invoiced orders are linked to their invoice, and Stripe calls carry
idempotency keys derived from the exact set of orders.
"""

from __future__ import annotations

import hashlib
import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.logging import get_logger
from app.models.organization import Partner
from app.models.payment import EventOrder, PartnerInvoice
from app.providers.payments import BillingIdentity, get_payment_provider

logger = get_logger("app.commission_invoices")

MONTHS_FR = (
    "janvier",
    "février",
    "mars",
    "avril",
    "mai",
    "juin",
    "juillet",
    "août",
    "septembre",
    "octobre",
    "novembre",
    "décembre",
)


def _previous_month(now: datetime) -> tuple[datetime, datetime, str]:
    start_this = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    start_prev = (
        start_this.replace(year=start_this.year - 1, month=12)
        if start_this.month == 1
        else start_this.replace(month=start_this.month - 1)
    )
    return start_prev, start_this, start_prev.strftime("%Y-%m")


def billing_missing(partner: Partner) -> list[str]:
    """The billing fields an invoice can't go out without (ADR-109)."""
    required = {
        "billing_name": partner.billing_name,
        "billing_address_line1": partner.billing_address_line1,
        "billing_postal_code": partner.billing_postal_code,
        "billing_city": partner.billing_city,
        "billing_country": partner.billing_country,
        "siren": partner.siren,
    }
    missing = [k for k, v in required.items() if not v]
    if (partner.vat_regime or "assujetti") == "assujetti" and not partner.vat_number:
        missing.append("vat_number")
    return missing


def _identity(partner: Partner) -> BillingIdentity:
    return BillingIdentity(
        name=str(partner.billing_name),
        email=partner.contact_email,
        address_line1=str(partner.billing_address_line1),
        postal_code=str(partner.billing_postal_code),
        city=str(partner.billing_city),
        country=str(partner.billing_country),
        siren=str(partner.siren),
        vat_number=partner.vat_number,
        partner_id=str(partner.id),
    )


def _split(order: EventOrder) -> tuple[int, int]:
    """(commission HT, payment fee HT). Sales from before the split was stored carry only their
    total, with no VAT then: it is all commission."""
    if order.commission_cents is not None:
        return order.commission_cents, order.payment_fee_cents or 0
    return order.application_fee_cents or 0, 0


def _lines(orders: list[EventOrder], label: str) -> tuple[list[tuple[str, int]], int, int]:
    commission = sum(_split(o)[0] for o in orders)
    payment_fee = sum(_split(o)[1] for o in orders)
    lines = [(f"Commission New Here sur ventes de billets — {label}", commission)]
    if payment_fee:
        lines.append((f"Frais de paiement Stripe refacturés — {label}", payment_fee))
    return lines, commission, payment_fee


def _key(prefix: str, orders: list[EventOrder]) -> str:
    ids = ",".join(sorted(str(o.id) for o in orders))
    return f"newhere-{prefix}-{hashlib.sha256(ids.encode()).hexdigest()[:40]}"


def run_monthly_invoices(db: Session, now: datetime | None = None) -> dict[str, Any]:
    """Invoice last month's fees per partner and credit refunded, already-invoiced fees."""
    now = now or datetime.now(UTC)
    start, end, period = _previous_month(now)
    label = f"{MONTHS_FR[start.month - 1]} {start.year}"
    provider = get_payment_provider()
    settings = get_settings()
    recap: dict[str, list[dict[str, Any]]] = {"invoices": [], "credit_notes": [], "skipped": []}
    # Invoice the actual Stripe fees (ADR-110), not the caps held at payment time.
    from app.services.payment_fees import settle_pending_fees

    settle_pending_fees(db)

    to_invoice = list(
        db.execute(
            select(EventOrder).where(
                EventOrder.stripe_account_id.is_not(None),
                EventOrder.commission_invoice_id.is_(None),
                EventOrder.application_fee_cents > 0,
                EventOrder.paid_at >= start,
                EventOrder.paid_at < end,
                or_(
                    EventOrder.status == "paid",
                    (EventOrder.status == "refunded") & EventOrder.application_fee_kept.is_(True),
                ),
            )
        ).scalars()
    )
    to_credit = list(
        db.execute(
            select(EventOrder).where(
                EventOrder.commission_invoice_id.is_not(None),
                EventOrder.commission_credit_note_id.is_(None),
                EventOrder.status == "refunded",
                EventOrder.application_fee_kept.is_(False),
            )
        ).scalars()
    )
    if not to_invoice and not to_credit:
        return recap
    tax_rate = provider.ensure_commission_tax_rate(settings.commission_vat_pct)

    by_account: dict[str, list[EventOrder]] = {}
    for o in to_invoice:
        by_account.setdefault(str(o.stripe_account_id), []).append(o)
    for account_id, orders in by_account.items():
        partner = db.scalar(select(Partner).where(Partner.stripe_account_id == account_id))
        if partner is None:
            continue
        missing = billing_missing(partner)
        if missing:
            recap["skipped"].append(
                {"partner_id": str(partner.id), "name": partner.name, "missing": missing}
            )
            continue
        try:
            partner.stripe_customer_id = provider.ensure_customer(
                partner.stripe_customer_id, _identity(partner)
            )
            lines, commission, payment_fee = _lines(orders, label)
            doc = provider.issue_invoice(
                partner.stripe_customer_id,
                lines=lines,
                currency=orders[0].currency or "eur",
                tax_rate_id=tax_rate,
                memo=f"Commission New Here — {len(orders)} billet(s) vendu(s) en {label}. "
                "Réglée par prélèvement sur chaque vente.",
                metadata={"newhere_partner_id": str(partner.id), "period": period},
                idempotency_key=_key(f"inv-{period}", orders),
            )
        except Exception as exc:  # retried next run: nothing linked
            logger.warning(
                "commission_invoice_failed",
                extra={"extra_fields": {"partner_id": str(partner.id), "error": str(exc)}},
            )
            recap["skipped"].append(
                {"partner_id": str(partner.id), "name": partner.name, "error": str(exc)}
            )
            continue
        invoice = PartnerInvoice(
            partner_id=partner.id,
            city_id=partner.city_id,
            kind="invoice",
            period=period,
            stripe_invoice_id=doc.stripe_id,
            number=doc.number,
            commission_cents=commission,
            payment_fee_cents=payment_fee,
            total_cents=doc.total_cents,
            currency=orders[0].currency or "eur",
            order_count=len(orders),
            pdf_url=doc.pdf_url,
        )
        db.add(invoice)
        db.flush()
        for o in orders:
            o.commission_invoice_id = invoice.id
        db.flush()
        recap["invoices"].append(
            {"partner_id": str(partner.id), "number": doc.number, "total_cents": doc.total_cents}
        )

    by_invoice: dict[uuid.UUID, list[EventOrder]] = {}
    for o in to_credit:
        assert o.commission_invoice_id is not None
        by_invoice.setdefault(o.commission_invoice_id, []).append(o)
    for invoice_id, orders in by_invoice.items():
        original = db.get(PartnerInvoice, invoice_id)
        if original is None or not original.stripe_invoice_id:
            continue
        lines, commission, payment_fee = _lines(orders, f"remboursements ({original.number})")
        try:
            doc = provider.issue_credit_note(
                original.stripe_invoice_id,
                lines=lines,
                tax_rate_id=tax_rate,
                memo=f"Avoir : commission rendue sur {len(orders)} billet(s) remboursé(s).",
                idempotency_key=_key(f"cn-{invoice_id}", orders),
            )
        except Exception as exc:
            logger.warning(
                "commission_credit_note_failed",
                extra={"extra_fields": {"invoice_id": str(invoice_id), "error": str(exc)}},
            )
            recap["skipped"].append({"invoice_id": str(invoice_id), "error": str(exc)})
            continue
        note = PartnerInvoice(
            partner_id=original.partner_id,
            city_id=original.city_id,
            kind="credit_note",
            period=now.strftime("%Y-%m"),
            stripe_invoice_id=original.stripe_invoice_id,
            stripe_credit_note_id=doc.stripe_id,
            number=doc.number,
            commission_cents=commission,
            payment_fee_cents=payment_fee,
            total_cents=doc.total_cents,
            currency=original.currency,
            order_count=len(orders),
            pdf_url=doc.pdf_url,
        )
        db.add(note)
        db.flush()
        for o in orders:
            o.commission_credit_note_id = note.id
        db.flush()
        recap["credit_notes"].append(
            {
                "partner_id": str(original.partner_id),
                "number": doc.number,
                "total_cents": doc.total_cents,
            }
        )
    logger.info(
        "commission_invoices_run",
        extra={
            "extra_fields": {
                "period": period,
                "invoices": len(recap["invoices"]),
                "credit_notes": len(recap["credit_notes"]),
                "skipped": len(recap["skipped"]),
            }
        },
    )
    return recap


def partner_invoices(db: Session, partner_id: uuid.UUID) -> list[PartnerInvoice]:
    return list(
        db.execute(
            select(PartnerInvoice)
            .where(PartnerInvoice.partner_id == partner_id)
            .order_by(PartnerInvoice.created_at.desc())
        ).scalars()
    )
