"""Ticket payments (separate from subscriptions). Anonymous orders carry user_id null
(ADR-017). An order is the PAYMENT record for a paid admission; on completion it creates the
attendee's `event_participants` row (participant-first, ADR-024) and links it via participant_id.
The attendance/QR/holder live on the participant, not here."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, uuid_pk


class EventOrder(Base, TimestampMixin):
    __tablename__ = "event_orders"

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id"), nullable=True, index=True
    )
    email: Mapped[str | None] = mapped_column(String, nullable=True)  # guest email / receipt
    holder_name: Mapped[str | None] = mapped_column(String, nullable=True)  # attendee name
    match_opt_in: Mapped[bool] = mapped_column(Boolean, default=False)  # → the participant
    occurrence_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("event_occurrences.id"), index=True)
    # Set on payment completion — the admission row this order paid for (participant-first).
    participant_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("event_participants.id"), nullable=True
    )
    stripe_checkout_session_id: Mapped[str | None] = mapped_column(String, nullable=True)
    # PaymentIntent id — the reference an operator refunds in the Stripe dashboard (ADR-073).
    stripe_payment_intent_id: Mapped[str | None] = mapped_column(String, nullable=True)
    # Refund reference + when it happened (ADR-088): a refund is issued through the provider
    # before the order is marked refunded, so a row that says `refunded` really was.
    stripe_refund_id: Mapped[str | None] = mapped_column(String, nullable=True)
    # Lot D2 (ADR-106): the partner's connected account a sale is paid out to (destination
    # charge), and what New Here keeps on it (commission + payment fee, the Stripe application
    # fee). Null = a New Here sale (first-party event, or partner not onboarded).
    stripe_account_id: Mapped[str | None] = mapped_column(String, nullable=True)
    application_fee_cents: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # On a refunded partner sale: True = the partner caused it and New Here kept its fee,
    # False = New Here gave it back (ADR-107). Null otherwise.
    application_fee_kept: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    # New Here's fee split, HT (ADR-109): commission and flat payment fee — the invoice lines.
    # application_fee_cents above is their total with VAT.
    commission_cents: Mapped[int | None] = mapped_column(Integer, nullable=True)
    payment_fee_cents: Mapped[int | None] = mapped_column(Integer, nullable=True)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Stripe's actual fee on the sale, and when New Here's fee was trued up to it (ADR-110):
    # until then payment_fee_cents is the cap held at payment time.
    stripe_fee_cents: Mapped[int | None] = mapped_column(Integer, nullable=True)
    payment_fee_settled_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # The monthly commission invoice this sale's fee is on, and the credit note that gave it back
    # after a refund (ADR-109).
    commission_invoice_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("partner_invoices.id"), nullable=True, index=True
    )
    commission_credit_note_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("partner_invoices.id"), nullable=True
    )
    # The partner payout this sale was paid out in (ADR-108); null = not paid out yet.
    payout_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("partner_payouts.id"), nullable=True, index=True
    )
    # The payout this sale's refund was deducted from: what the refund took from the partner's
    # Stripe balance beyond what was left of the sale there (ADR-108); null = not netted yet.
    refund_payout_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("partner_payouts.id"), nullable=True, index=True
    )
    refunded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    status: Mapped[str] = mapped_column(String, default="pending")  # pending | paid | refunded
    amount_cents: Mapped[int] = mapped_column(Integer)
    currency: Mapped[str] = mapped_column(String, default="eur")
    # Porte B guest checkout (ADR-093): language of the follow-up emails, the partner whose link
    # brought the buyer, and the « 18 ans ou plus » + CGV boxes ticked at purchase.
    locale: Mapped[str] = mapped_column(String, default="fr")
    ref_partner_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("partners.id"), nullable=True
    )
    adult_confirmed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    terms_accepted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )


class PartnerPayout(Base, TimestampMixin):
    """One payout of a partner's ticket sales to its bank account (lot D3, ADR-108): the net of
    its paid, unrefunded sales whose date ended at least `payout_delay_days` ago."""

    __tablename__ = "partner_payouts"

    id: Mapped[uuid.UUID] = uuid_pk()
    partner_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("partners.id"), index=True)
    city_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("cities.id"), index=True)  # tenant
    stripe_account_id: Mapped[str] = mapped_column(String)
    stripe_payout_id: Mapped[str | None] = mapped_column(String, nullable=True, unique=True)
    amount_cents: Mapped[int] = mapped_column(Integer)
    currency: Mapped[str] = mapped_column(String, default="eur")
    order_count: Mapped[int] = mapped_column(Integer, default=0)
    # pending (asked to Stripe) | paid (reached the bank) | failed | canceled — from Stripe's
    # payout.* Connect events.
    status: Mapped[str] = mapped_column(String, default="pending")
    failure_message: Mapped[str | None] = mapped_column(String, nullable=True)


class PartnerInvoice(Base, TimestampMixin):
    """A monthly New Here → partner invoice for the fees kept on its sales, or a credit note
    giving fees back after refunds (ADR-109). Issued and numbered by Stripe Invoicing; already
    settled (the fees were kept on each sale), so marked paid out of band."""

    __tablename__ = "partner_invoices"

    id: Mapped[uuid.UUID] = uuid_pk()
    partner_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("partners.id"), index=True)
    city_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("cities.id"), index=True)  # tenant
    kind: Mapped[str] = mapped_column(String)  # invoice | credit_note
    period: Mapped[str] = mapped_column(String)  # YYYY-MM (sales month, or the run's month)
    stripe_invoice_id: Mapped[str | None] = mapped_column(String, nullable=True)
    stripe_credit_note_id: Mapped[str | None] = mapped_column(String, nullable=True)
    number: Mapped[str | None] = mapped_column(String, nullable=True)  # Stripe's legal number
    commission_cents: Mapped[int] = mapped_column(Integer, default=0)  # HT
    payment_fee_cents: Mapped[int] = mapped_column(Integer, default=0)  # HT
    total_cents: Mapped[int] = mapped_column(Integer, default=0)  # TTC
    currency: Mapped[str] = mapped_column(String, default="eur")
    order_count: Mapped[int] = mapped_column(Integer, default=0)
    pdf_url: Mapped[str | None] = mapped_column(String, nullable=True)


class PaymentEvent(Base):
    __tablename__ = "payment_events"

    id: Mapped[uuid.UUID] = uuid_pk()
    stripe_event_id: Mapped[str] = mapped_column(String, unique=True)
    event_type: Mapped[str] = mapped_column(String)
    payload: Mapped[dict] = mapped_column(JSONB, default=dict)
    processed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
