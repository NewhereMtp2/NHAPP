from __future__ import annotations

import uuid
from typing import Literal

from pydantic import BaseModel, EmailStr


class DevLoginRequest(BaseModel):
    email: EmailStr


class SyncRequest(BaseModel):
    """Consent given on the sign-up screen (ADR-092). Required only when /auth/sync creates the
    account; ignored for an existing one."""

    adult_confirmed: bool = False
    terms_accepted: bool = False
    locale: str | None = None  # language picked before sign-up (A1-0 / B-2)
    # Where a guest buyer activated their space (porte B analytics, ADR-093).
    activation_step: Literal["B-3", "M4", "M5", "B-5", "B-6"] | None = None


class PurchaseLinkRequest(BaseModel):
    email: EmailStr


class PurchaseLinkConfirm(BaseModel):
    email: EmailStr
    code: str


class PurchaseLinkResult(BaseModel):
    linked: int


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class PendingLegal(BaseModel):
    """A new CGU/CGV version the member must accept before going on (ADR-103)."""

    id: uuid.UUID
    kind: str
    version: int
    title: str
    url: str
    summary: str | None = None


class MeResponse(BaseModel):
    id: uuid.UUID
    email: str
    display_name: str
    avatar_url: str | None = None
    city_id: uuid.UUID | None
    locale: str
    roles: list[str]
    pending_legal: list[PendingLegal] = []
    # An admin who must still pass two-factor: the admin roles are withheld until then.
    mfa_required: bool = False
