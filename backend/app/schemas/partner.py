from __future__ import annotations

import uuid

from pydantic import BaseModel, ConfigDict


class PartnerCreate(BaseModel):
    name: str
    city_id: uuid.UUID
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
    status: str


class PartnerContext(BaseModel):
    """A partner the current user can manage (via organization membership)."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    city_id: uuid.UUID
    organization_id: uuid.UUID
    role: str
