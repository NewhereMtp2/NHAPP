from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, EmailStr


class PartnerInviteRequest(BaseModel):
    email: EmailStr | None = None  # None = open link (any logged-in user can accept)
    role: str = "partner_admin"


class PartnerInviteResponse(BaseModel):
    id: uuid.UUID
    token: str
    url: str
    email: str | None
    role: str
    status: str
    expires_at: datetime
    emailed: bool
    created_at: datetime | None = None
    reminded_at: datetime | None = None
    accepted_at: datetime | None = None
    cancelled_at: datetime | None = None


class InvitationInfo(BaseModel):
    token: str
    partner_name: str
    email: str | None
    role: str
    status: str
    expired: bool


class AcceptInviteRequest(BaseModel):
    token: str


class CityOption(BaseModel):
    id: uuid.UUID
    slug: str
    name: str
