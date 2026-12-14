"""Partner offers, their redemptions, and back-office broadcasts (M7).

An offer is partner-authored content (ADR-022 source_locale) scoped to a city (tenant,
ADR-013). Members redeem a published offer; the merchant validates visually (no POS at MVP).
A redemption is recorded once per (offer, user) and can carry an optional 1-5 rating (ADR-027).
Admins broadcast an offer to an audience via the notification abstraction, audited here (ADR-026).
"""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, uuid_pk

# Controlled offer-type vocabulary (02-functional-specs "Offer types").
OFFER_TYPES = ("local_promotion", "partner_service", "affiliate_link")
# Offer lifecycle (ADR-046 + partner review ADR-072): draft (editing) → pending_review (partner
# submitted) → published (member-visible) → archived (withdrawn); rejected carries a reason.
OFFER_STATUSES = ("draft", "pending_review", "published", "rejected", "archived")


class Offer(Base, TimestampMixin):
    __tablename__ = "offers"

    id: Mapped[uuid.UUID] = uuid_pk()
    # NULL = NewHere first-party offer (ADR-048); otherwise the owning partner (ADR-046).
    partner_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("partners.id"), nullable=True, index=True
    )
    city_id: Mapped[uuid.UUID] = mapped_column(  # tenant (ADR-013); from the partner, or explicit
        ForeignKey("cities.id"), index=True
    )
    title: Mapped[str] = mapped_column(String)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    source_locale: Mapped[str] = mapped_column(String, default="fr")
    offer_type: Mapped[str] = mapped_column(String, default="local_promotion")
    # Facial price in cents — what a non-member pays at the merchant. Offers are never paid
    # through the app (the member redeems in store), so this is display-only: it exists so the
    # public embed can show a real price and strike it against the member price. EUR at MVP,
    # like every other amount (one city, ADR-013) — no currency column until that changes.
    price_cents: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # Member benefit, shown on the offer: a % discount (local_promotion) and/or a free gift text.
    discount_pct: Mapped[int | None] = mapped_column(Integer, nullable=True)  # 0-100
    gift_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Destination of an `affiliate_link` offer, supplied by the partner but entered by NewHere:
    # partners cannot pick that type themselves (staff-only, see services/offers).
    affiliate_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Upper bound of an indicative price range (« de 40 à 80 € », ADR-102); null = single price.
    price_max_cents: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # Offer wizard (ADR-102): 'service' | 'product' | 'deal' (null = legacy offer); payment mode
    # 'free' | 'app' | 'onsite'; VAT override (None = the partner's regime); attestation; and the
    # kind-specific fields (service: mode/duration; product: variants/delivery; deal: conditions).
    kind: Mapped[str | None] = mapped_column(String, nullable=True)
    payment_mode: Mapped[str | None] = mapped_column(String, nullable=True)
    vat_rate: Mapped[str | None] = mapped_column(String, nullable=True)
    attested_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    details: Mapped[dict] = mapped_column(JSONB, default=dict, server_default="{}")
    status: Mapped[str] = mapped_column(String, default="draft", index=True)
    # Rejection reason from partner-content review (ADR-072); null unless rejected.
    moderation_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Privileged first-party prominence (ADR-048); only platform staff may set it.
    is_featured: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    starts_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class OfferRedemption(Base):
    """A member marking an offer as used. One row per (offer, user); `times_used` counts repeat
    uses of a reusable promo (the row stays unique, the counter increments — user.md)."""

    __tablename__ = "offer_redemptions"
    __table_args__ = (UniqueConstraint("offer_id", "user_id"),)

    id: Mapped[uuid.UUID] = uuid_pk()
    offer_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("offers.id"), index=True)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"), index=True)
    times_used: Mapped[int] = mapped_column(Integer, default=1, server_default="1", nullable=False)
    status: Mapped[str] = mapped_column(String, default="redeemed")  # redeemed
    redeemed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    rating: Mapped[int | None] = mapped_column(Integer, nullable=True)  # optional 1-5 (ADR-027)
    comment: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class OfferBroadcast(Base, TimestampMixin):
    """Back-office push of an offer to a selected audience (ADR-026).

    Email carries the admin's free text (translated per recipient); WhatsApp uses an approved
    template. Each recipient gets a `notifications` row; this table is the campaign-level audit.
    """

    __tablename__ = "offer_broadcasts"

    id: Mapped[uuid.UUID] = uuid_pk()
    offer_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("offers.id"), index=True)
    created_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"), index=True)
    channel: Mapped[str] = mapped_column(String)  # 'email' | 'whatsapp'
    email_body: Mapped[str | None] = mapped_column(Text, nullable=True)
    email_body_locale: Mapped[str | None] = mapped_column(String, nullable=True)
    template_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("message_templates.id"), nullable=True
    )
    audience_filter: Mapped[dict] = mapped_column(JSONB, default=dict)
    recipient_count: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String, default="draft")  # draft|sending|sent|failed


class OfferDraft(Base, TimestampMixin):
    """The offer wizard's work in progress, saved server-side so it resumes on any device
    (ADR-102). `state` is the wizard's own JSON; submitting turns it into an Event (event,
    course) or an Offer (service, product, deal) and records which in `result_*`."""

    __tablename__ = "offer_drafts"

    id: Mapped[uuid.UUID] = uuid_pk()
    city_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("cities.id"), index=True)  # tenant
    partner_id: Mapped[uuid.UUID | None] = mapped_column(  # null = New Here (admin)
        ForeignKey("partners.id"), nullable=True, index=True
    )
    author_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"), index=True)
    state: Mapped[dict] = mapped_column(JSONB, default=dict, server_default="{}")
    status: Mapped[str] = mapped_column(String, default="draft")  # draft | submitted
    result_type: Mapped[str | None] = mapped_column(String, nullable=True)  # event | offer
    result_id: Mapped[uuid.UUID | None] = mapped_column(nullable=True)
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
