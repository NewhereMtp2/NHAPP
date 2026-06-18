from __future__ import annotations

import uuid

from pydantic import BaseModel

SUPPORTED_LOCALES = ("fr", "en", "es")


class ProfileResponse(BaseModel):
    user_id: uuid.UUID
    display_name: str
    avatar_url: str | None
    locale: str
    city_id: uuid.UUID | None
    interests: list[str]
    spoken_languages: list[str]
    preferred_category_slugs: list[str]
    allow_contact_requests: bool
    social_visibility: str
    # Contact channels revealed to a match (ADR-024).
    phone: str | None
    whatsapp: str | None
    telegram: str | None
    instagram: str | None


class ProfileUpdate(BaseModel):
    display_name: str | None = None
    avatar_url: str | None = None  # profile picture (object-storage URL, "" clears it)
    locale: str | None = None
    interests: list[str] | None = None
    spoken_languages: list[str] | None = None
    preferred_category_slugs: list[str] | None = None
    allow_contact_requests: bool | None = None
    social_visibility: str | None = None
    city_slug: str | None = None
    phone: str | None = None
    whatsapp: str | None = None
    telegram: str | None = None
    instagram: str | None = None
