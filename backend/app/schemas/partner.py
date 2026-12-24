from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict


class PartnerCreate(BaseModel):
    name: str
    # Optional: defaults to the active city server-side (ADR-057).
    city_id: uuid.UUID | None = None
    organization_name: str | None = None
    description: str | None = None
    website_url: str | None = None
    type: str = "partenaire"  # partenaire | city_connector (ADR-111)


class PartnerResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    city_id: uuid.UUID
    description: str | None
    website_url: str | None
    logo_url: str | None
    address: str | None = None
    instagram: str | None = None
    facebook: str | None = None
    linkedin: str | None = None
    tiktok: str | None = None
    youtube: str | None = None
    whatsapp: str | None = None
    keywords: list[str] = []
    terms: str | None = None
    languages: list[str] = []
    contact_email: str | None = None
    contact_phone: str | None = None
    status: str
    type: str = "partenaire"
    ref_code: str | None = None


class PartnerProfile(BaseModel):
    """The full editable partner profile (partner.md): logo, description, address, social links."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    city_id: uuid.UUID
    description: str | None
    logo_url: str | None
    website_url: str | None
    address: str | None
    instagram: str | None
    facebook: str | None
    linkedin: str | None
    tiktok: str | None = None
    youtube: str | None = None
    whatsapp: str | None = None
    keywords: list[str] = []
    terms: str | None = None
    languages: list[str] = []
    # Public contact for member questions about an event (ADR-084).
    contact_email: str | None = None
    contact_phone: str | None = None
    legal_form: str | None = None  # ADR-102
    vat_regime: str | None = None  # assujetti | franchise | exonere (ADR-102)
    # Billing identity for New Here's commission invoices (ADR-109).
    billing_name: str | None = None
    billing_address_line1: str | None = None
    billing_postal_code: str | None = None
    billing_city: str | None = None
    billing_country: str | None = None
    siren: str | None = None
    vat_number: str | None = None
    status: str
    profile_updated_at: datetime | None = None


class PartnerProfileUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    logo_url: str | None = None
    website_url: str | None = None
    address: str | None = None
    instagram: str | None = None
    facebook: str | None = None
    linkedin: str | None = None
    tiktok: str | None = None
    youtube: str | None = None
    whatsapp: str | None = None
    keywords: list[str] | None = None
    terms: str | None = None
    languages: list[str] | None = None
    contact_email: str | None = None
    contact_phone: str | None = None
    legal_form: str | None = None
    vat_regime: str | None = None
    billing_name: str | None = None
    billing_address_line1: str | None = None
    billing_postal_code: str | None = None
    billing_city: str | None = None
    billing_country: str | None = None
    siren: str | None = None
    vat_number: str | None = None


class PartnerContext(BaseModel):
    """A partner the current user can manage (via organization membership)."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    city_id: uuid.UUID
    organization_id: uuid.UUID
    role: str


class PartnerMember(BaseModel):
    email: str
    display_name: str
    role: str
    joined_at: datetime


class PartnerAdminView(BaseModel):
    """Partner row of « Tous les partenaires » (ADR-111). `status` is the display status:
    to_invite | invited | active | suspended | archived."""

    id: uuid.UUID
    name: str
    city_id: uuid.UUID
    type: str
    verified_at: datetime | None = None
    code: str
    join_url: str
    status: str
    offers_online: int
    participants: int
    members: list[PartnerMember]
    pending_invites: int
    account_created: bool = False  # a member has joined (invitation finalized)
    created_at: datetime
    suspended_at: datetime | None = None
    archived_at: datetime | None = None


class PartnerAdminPage(BaseModel):
    items: list[PartnerAdminView]
    total: int
    page: int
    page_size: int
    stale_invites: int  # pending invitations with no answer for 7 days (banner)


class PartnerAdminCreate(BaseModel):
    name: str
    type: str = "partenaire"
    email: str | None = None  # optional: without it the admin gets a link to copy


class PartnerAdminCreated(BaseModel):
    partner: PartnerAdminView
    invitation_url: str | None = None
    emailed: bool = False


class PartnerStatusChange(BaseModel):
    reason: str | None = None


class PartnerTypeChange(BaseModel):
    type: str


class PartnerVerifiedChange(BaseModel):
    verified: bool


class PartnerHistoryEntry(BaseModel):
    id: uuid.UUID
    created_at: datetime
    action: str
    author_email: str | None = None
    author_name: str | None = None
    before: dict | None = None
    after: dict | None = None
    meta: dict = {}


class PartnerCodePreview(BaseModel):
    code: str


class RemindAllResult(BaseModel):
    reminded: int


class PartnerPayments(BaseModel):
    """A partner's Stripe Connect status and commission terms (ADR-105)."""

    partner_id: uuid.UUID
    status: str  # none | pending | active | restricted
    charges_enabled: bool
    payouts_enabled: bool
    disabled_reason: str | None = None
    fees_payer: str  # partner | newhere
    commission_rate_pct: float
    payout_delay_days: int
    # Billing fields still missing for the commission invoices (ADR-109); empty = complete.
    billing_missing: list[str] = []


class PartnerPayoutItem(BaseModel):
    """One payout of the partner's ticket sales to its bank (ADR-108)."""

    id: uuid.UUID
    amount_cents: int
    currency: str
    order_count: int
    status: str  # pending | paid | failed | canceled
    failure_message: str | None = None
    created_at: datetime


class PartnerInvoiceItem(BaseModel):
    """A New Here commission invoice or credit note for the partner (ADR-109)."""

    id: uuid.UUID
    kind: str  # invoice | credit_note
    period: str  # YYYY-MM
    number: str | None = None
    commission_cents: int
    payment_fee_cents: int
    total_cents: int  # TTC
    currency: str
    order_count: int
    pdf_url: str | None = None
    created_at: datetime


class OnboardingLink(BaseModel):
    url: str


class PartnerPaymentTerms(BaseModel):
    fees_payer: str
    commission_rate_pct: float | None = None
