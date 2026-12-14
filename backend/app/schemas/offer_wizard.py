"""Offer wizard contracts (ADR-102). The draft `state` is the wizard's own JSON."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict


class OfferDraftIn(BaseModel):
    partner_id: uuid.UUID | None = None  # null = New Here (admin only)
    state: dict[str, Any] = {}


class OfferDraftSave(BaseModel):
    state: dict[str, Any]


class OfferDraftOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    partner_id: uuid.UUID | None
    state: dict[str, Any]
    status: str
    result_type: str | None = None
    result_id: uuid.UUID | None = None
    updated_at: datetime


class OfferDraftSubmitted(BaseModel):
    entity_type: str  # event | offer
    id: uuid.UUID
    slug: str | None = None
    status: str  # pending_review (partner) | published (admin)


class WizardSettings(BaseModel):
    commission_rate_pct: float
    commission_vat_pct: float
    vat_regime: str | None
    legal_form: str | None
    default_address: str | None
    languages: list[str]
    contact_email: str | None
    partner_name: str


class DescribeRequest(BaseModel):
    kind: str
    keywords: str


class TranslateRequest(BaseModel):
    text: str


class Descriptions(BaseModel):
    fr: str = ""
    en: str = ""
    es: str = ""
