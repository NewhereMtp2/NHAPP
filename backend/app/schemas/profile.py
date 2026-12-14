from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Any

from pydantic import BaseModel

SUPPORTED_LOCALES = ("fr", "en", "es")


class ProfileResponse(BaseModel):
    user_id: uuid.UUID
    display_name: str
    avatar_url: str | None
    bio: str | None
    locale: str
    city_id: uuid.UUID | None
    interests: list[str]
    spoken_languages: list[str]
    preferred_category_slugs: list[str]
    allow_contact_requests: bool
    social_visibility: str
    arrival_situation: str | None = None  # 'considering' | 'planning' | 'arrived' (ADR-090)
    shared_contact_channels: list[str] = []  # channels revealed to connections (ADR-090)
    # Arrival profile referential (ADR-091). Q4 languages = spoken_languages.
    arrival_month: date | None = None
    arrival_status: str | None = None  # computed: not_arrived | recent | settled
    situations: list[str] = []
    situation_other: str | None = None  # free text behind « Autre » (ADR-101)
    districts: list[str] = []
    priority_needs: list[str] = []
    priority_needs_other: str | None = None
    # Contact channels revealed to a match (ADR-024).
    phone: str | None
    whatsapp: str | None
    telegram: str | None
    instagram: str | None


class PublicUserProfile(BaseModel):
    """Public view of a member, shown on their show page + linked from people lists. Only
    low-sensitivity fields — no contact channels, email or locale (ADR-024 privacy)."""

    id: uuid.UUID
    display_name: str
    avatar_url: str | None
    bio: str | None
    interests: list[str]
    preferred_category_slugs: list[str]


class ProfileUpdate(BaseModel):
    display_name: str | None = None
    avatar_url: str | None = None  # profile picture (object-storage URL, "" clears it)
    bio: str | None = None  # short public bio shown on the profile page
    locale: str | None = None
    interests: list[str] | None = None
    spoken_languages: list[str] | None = None
    preferred_category_slugs: list[str] | None = None
    allow_contact_requests: bool | None = None
    social_visibility: str | None = None
    arrival_situation: str | None = None  # "" clears it
    shared_contact_channels: list[str] | None = None
    city_slug: str | None = None
    phone: str | None = None
    whatsapp: str | None = None
    telegram: str | None = None
    instagram: str | None = None


class OnboardingQuestion(BaseModel):
    key: str
    required: bool
    answered: bool
    skipped: bool


class OnboardingState(BaseModel):
    """Where the member stands in the 5-question referential (ADR-091). `next_key` is the first
    unanswered question — resuming is just showing it."""

    questions: list[OnboardingQuestion]
    next_key: str | None
    answered_count: int
    total: int
    remaining: int
    completed: bool
    completed_at: datetime | None
    arrival_status: str | None


class OnboardingAnswer(BaseModel):
    value: Any = None  # 'YYYY-MM' for arrival_month, list[str] otherwise
    other_text: str | None = None  # required with 'other' on situation / priority_needs (ADR-101)
    skipped: bool = False  # districts only (« Passer »)
    source: str = "onboarding_a1"  # onboarding_a1 | activation_b1 | matching_b3 | profile


class DistrictSector(BaseModel):
    sector: str
    districts: list[str]
