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
    status: str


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
    """Partner row for the back-office: who has joined + pending invitations."""

    id: uuid.UUID
    name: str
    city_id: uuid.UUID
    status: str
    members: list[PartnerMember]
    pending_invites: int
    account_created: bool = False  # a member has joined (invitation finalized)


class PartnerPayments(BaseModel):
    """A partner's Stripe Connect status and commission terms (ADR-105)."""

    partner_id: uuid.UUID
    status: str  # none | pending | active | restricted
    charges_enabled: bool
    payouts_enabled: bool
    disabled_reason: str | None = None
    fees_payer: str  # partner | newhere
    commission_rate_pct: float
    # Flat payment fee added to the commission when the partner bears the fees (ADR-106).
    payment_fee_pct: float
    payment_fee_fixed_cents: int
    payout_delay_days: int


class PartnerPayoutItem(BaseModel):
    """One payout of the partner's ticket sales to its bank (ADR-108)."""

    id: uuid.UUID
    amount_cents: int
    currency: str
    order_count: int
    status: str  # pending | paid | failed | canceled
    failure_message: str | None = None
    created_at: datetime


class OnboardingLink(BaseModel):
    url: str


class PartnerPaymentTerms(BaseModel):
    fees_payer: str
    commission_rate_pct: float | None = None
