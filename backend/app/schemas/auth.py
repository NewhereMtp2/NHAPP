from __future__ import annotations

import uuid

from pydantic import BaseModel, EmailStr


class DevLoginRequest(BaseModel):
    email: EmailStr


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class MeResponse(BaseModel):
    id: uuid.UUID
    email: str
    display_name: str
    city_id: uuid.UUID | None
    locale: str
    roles: list[str]
