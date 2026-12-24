"""Organizations, their members, and partners.

Partner is included from J2 because the dev seed creates a partner_admin + organization
+ partner. Partner carries `city_id` (tenant, ADR-013).
"""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import ARRAY, Boolean, DateTime, Float, ForeignKey, String, Text, event, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, uuid_pk


class Organization(Base, TimestampMixin):
    __tablename__ = "organizations"

    id: Mapped[uuid.UUID] = uuid_pk()
    name: Mapped[str] = mapped_column(String)
    type: Mapped[str] = mapped_column(String, default="partner")


class OrganizationMember(Base):
    """Organization-scoped roles for partner members."""

    __tablename__ = "organization_members"

    id: Mapped[uuid.UUID] = uuid_pk()
    organization_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organizations.id"), index=True)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"), index=True)
    role: Mapped[str] = mapped_column(String)  # 'partner_admin' | 'partner_member'
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class Partner(Base, TimestampMixin):
    __tablename__ = "partners"

    id: Mapped[uuid.UUID] = uuid_pk()
    organization_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organizations.id"))
    city_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("cities.id"), index=True)  # tenant
    name: Mapped[str] = mapped_column(String)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    source_locale: Mapped[str] = mapped_column(String, default="fr")
    logo_url: Mapped[str | None] = mapped_column(String, nullable=True)
    # Partner code (ADR-111): `?ref=` value and code typed at signup, e.g. MARINA27. Drawn from
    # the name on insert when not given (listener below), never changed afterwards.
    ref_code: Mapped[str] = mapped_column(String, unique=True)
    # partenaire | city_connector (ADR-111): same screens and rights. A City Connector gets the
    # « Vérifié » badge once an admin has checked its documents.
    type: Mapped[str] = mapped_column(String, default="partenaire", server_default="partenaire")
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # use_alter: users already points at partners (referral_partner_id), a cycle otherwise.
    verified_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", use_alter=True, name="fk_partners_verified_by"), nullable=True
    )
    website_url: Mapped[str | None] = mapped_column(String, nullable=True)
    # Public profile (partner.md): activity address + social links.
    address: Mapped[str | None] = mapped_column(Text, nullable=True)
    # How a member reaches the organizer with a question about an event (ADR-084). Public on
    # purpose and separate from the account emails of the team members, which stay private.
    contact_email: Mapped[str | None] = mapped_column(String, nullable=True)
    contact_phone: Mapped[str | None] = mapped_column(String, nullable=True)
    instagram: Mapped[str | None] = mapped_column(String, nullable=True)
    facebook: Mapped[str | None] = mapped_column(String, nullable=True)
    linkedin: Mapped[str | None] = mapped_column(String, nullable=True)
    # The channels partners actually asked for beyond the first three (ADR-085).
    tiktok: Mapped[str | None] = mapped_column(String, nullable=True)
    youtube: Mapped[str | None] = mapped_column(String, nullable=True)
    whatsapp: Mapped[str | None] = mapped_column(String, nullable=True)
    # Free-text keywords the partner describes themselves with. A *search and discovery* signal,
    # deliberately separate from the controlled category taxonomy (ADR-019) — same split as a
    # member's free `interests` vs their preferred categories.
    keywords: Mapped[list[str]] = mapped_column(ARRAY(String), default=list)
    # The partner's own terms, shown on their events and offers (ADR-085). Their contract with
    # the attendee is theirs, not NewHere's.
    terms: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Languages spoken by the partner (locale slugs fr/en/es), shown to members on the partner's
    # events so they know whether they'll be understood (client request; distinct from ADR-030's
    # per-event `languages` recommendation signal).
    languages: Mapped[list[str]] = mapped_column(ARRAY(String), default=list)
    # Offer wizard (ADR-102): legal form (association | micro_entreprise | societe | collectivite
    # | particulier_connector) and VAT regime (assujetti | franchise | exonere), entered once on
    # the profile and applied to every offer unless overridden on that offer.
    legal_form: Mapped[str | None] = mapped_column(String, nullable=True)
    vat_regime: Mapped[str | None] = mapped_column(String, nullable=True)
    # When the partner (or an admin) last saved the profile — shown as « Enregistré le … ».
    # Set by the profile update only, not by webhooks touching the Stripe mirror.
    profile_updated_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # Stored lifecycle (ADR-111): active | suspended | archived. The admin list shows « À
    # inviter » / « Invité » / « Actif » for an active partner, derived from its invitations and
    # members (services/partner_admin.display_status).
    status: Mapped[str] = mapped_column(String, default="active")
    suspended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Stripe Connect (ADR-105): the partner's Express account and its capability flags, mirrored
    # from Stripe (account.updated webhook / manual refresh). Who bears the Stripe fees sets the
    # default commission (ADR-104); commission_rate_pct overrides it for this partner.
    stripe_account_id: Mapped[str | None] = mapped_column(String, nullable=True, unique=True)
    stripe_charges_enabled: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false"
    )
    stripe_payouts_enabled: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false"
    )
    stripe_details_submitted: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false"
    )
    stripe_disabled_reason: Mapped[str | None] = mapped_column(String, nullable=True)
    stripe_fees_payer: Mapped[str] = mapped_column(
        String, default="partner", server_default="partner"
    )
    commission_rate_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    # Billing identity for New Here's commission invoices (ADR-109): legal name, billing address,
    # SIREN, and the intra-EU VAT number when the partner is VAT-registered. The partner's
    # Stripe Customer on New Here's account carries them.
    billing_name: Mapped[str | None] = mapped_column(String, nullable=True)
    billing_address_line1: Mapped[str | None] = mapped_column(String, nullable=True)
    billing_postal_code: Mapped[str | None] = mapped_column(String, nullable=True)
    billing_city: Mapped[str | None] = mapped_column(String, nullable=True)
    billing_country: Mapped[str | None] = mapped_column(String, nullable=True)
    siren: Mapped[str | None] = mapped_column(String, nullable=True)
    vat_number: Mapped[str | None] = mapped_column(String, nullable=True)
    stripe_customer_id: Mapped[str | None] = mapped_column(String, nullable=True)


@event.listens_for(Partner, "before_insert")
def _assign_partner_code(_mapper, connection, target: Partner) -> None:
    if target.ref_code:
        return
    from sqlalchemy import select

    from app.services.partner_code import candidate

    for _ in range(50):
        code = candidate(target.name or "")
        if connection.execute(select(Partner.id).where(Partner.ref_code == code)).first() is None:
            target.ref_code = code
            return
    raise RuntimeError("could not generate a unique partner code")
