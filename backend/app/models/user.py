"""Users, platform roles, and profiles.

Every user carries `city_id` (the tenant discriminator) so the schema stays RLS-ready
even though RLS is off at MVP (ADR-021). Notification opt-ins live only on
`notification_preferences` (ADR-020), not here.
"""

from __future__ import annotations

import uuid
from datetime import date, datetime

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, uuid_pk


class User(Base, TimestampMixin):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = uuid_pk()
    auth_user_id: Mapped[uuid.UUID] = mapped_column(unique=True, index=True)
    city_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("cities.id"), nullable=True, index=True
    )
    email: Mapped[str] = mapped_column(String, index=True)
    # Contact channels, revealed to a match (ADR-024), gated by profile.social_visibility.
    phone: Mapped[str | None] = mapped_column(String, nullable=True)
    whatsapp: Mapped[str | None] = mapped_column(String, nullable=True)
    telegram: Mapped[str | None] = mapped_column(String, nullable=True)
    instagram: Mapped[str | None] = mapped_column(String, nullable=True)
    display_name: Mapped[str] = mapped_column(String)
    avatar_url: Mapped[str | None] = mapped_column(String, nullable=True)
    bio: Mapped[str | None] = mapped_column(Text, nullable=True)
    locale: Mapped[str] = mapped_column(String, default="fr")  # 'fr' | 'en' | 'es'
    status: Mapped[str] = mapped_column(String, default="active")  # 'active' | 'anonymized'
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Consent recorded at account creation (ADR-092): « J'ai 18 ans ou plus » + CGU/privacy.
    # Null on accounts created before ADR-092 (grandfathered).
    adult_confirmed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    terms_accepted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # First partner whose link brought this member (porte B, ADR-093). Set once, never changed:
    # the attribution the affiliation lot builds on.
    referral_partner_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("partners.id"), nullable=True
    )


class UserRole(Base):
    """Platform-level staff roles. Plain `user` is implicit (no row)."""

    __tablename__ = "user_roles"
    __table_args__ = (UniqueConstraint("user_id", "role", "city_id"),)

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"), index=True)
    role: Mapped[str] = mapped_column(String)  # 'admin' | 'super_admin'
    city_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("cities.id"), nullable=True
    )  # null = all cities
    granted_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


ARRIVAL_SITUATIONS = ("considering", "planning", "arrived")
CONTACT_CHANNELS = ("email", "phone", "whatsapp", "telegram", "instagram")
DEFAULT_SHARED_CHANNELS = ("phone", "whatsapp", "telegram", "instagram")


class UserProfile(Base, TimestampMixin):
    __tablename__ = "user_profiles"

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"), primary_key=True)
    interests: Mapped[list] = mapped_column(JSONB, default=list)  # free text, embedding-only
    spoken_languages: Mapped[list[str]] = mapped_column(ARRAY(String), default=list)
    social_visibility: Mapped[str] = mapped_column(String, default="matches_only")
    allow_contact_requests: Mapped[bool] = mapped_column(Boolean, default=True)
    # Where the member stands in their move (ADR-090): 'considering' | 'planning' | 'arrived'.
    arrival_situation: Mapped[str | None] = mapped_column(String, nullable=True)
    # Contact channels the member agrees to reveal to their connections (ADR-090), a subset of
    # CONTACT_CHANNELS. Default = the pre-090 behaviour (handles yes, email no); [] = nothing.
    # Arrival profile referential (ADR-091): 5 questions shared by both entry doors, asked once.
    # Q4 (languages) reuses `spoken_languages`. Vocabularies live in services/onboarding.py.
    arrival_month: Mapped[date | None] = mapped_column(Date, nullable=True)  # 1st of the month
    situations: Mapped[list[str]] = mapped_column(ARRAY(String), default=list, server_default="{}")
    districts: Mapped[list[str]] = mapped_column(ARRAY(String), default=list, server_default="{}")
    districts_skipped: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    priority_needs: Mapped[list[str]] = mapped_column(
        ARRAY(String), default=list, server_default="{}"
    )
    # Free text behind « Autre » on Q2 and Q5 (ADR-101); set only while 'other' is chosen.
    situation_other: Mapped[str | None] = mapped_column(String, nullable=True)
    priority_needs_other: Mapped[str | None] = mapped_column(String, nullable=True)
    # {question_key: source} — 'onboarding_a1' | 'activation_b1' | 'matching_b3' | 'profile'.
    answer_sources: Mapped[dict] = mapped_column(JSONB, default=dict, server_default="{}")
    onboarding_completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # B3 matching form (ADR-095): context « amical » / « professionnel » / both, and the explicit
    # matching consent, distinct from the CGU (« consentement explicite et distinct »).
    match_context: Mapped[str | None] = mapped_column(String, nullable=True)
    matching_consent_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    shared_contact_channels: Mapped[list[str]] = mapped_column(
        ARRAY(String),
        default=lambda: list(DEFAULT_SHARED_CHANNELS),
        server_default="{phone,whatsapp,telegram,instagram}",
    )


class BetaSurveyResponse(Base, TimestampMixin):
    """Beta-only intake questionnaire filled before sign-up (ADR-090), so beta feedback can be
    tied to who the tester is. One row per user; free-form `answers` (the form evolves fast).
    Carries `city_id` + owner `user_id` (RLS-ready, ADR-021); anonymized with the account."""

    __tablename__ = "beta_survey_responses"

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"), unique=True, index=True)
    city_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("cities.id"), nullable=True, index=True
    )
    answers: Mapped[dict] = mapped_column(JSONB, default=dict)


class PurchaseLinkCode(Base, TimestampMixin):
    """« Je ne trouve pas mon billet » (ADR-092): a 6-digit code mailed to the address used for a
    guest purchase, proving ownership before its purchases are attached to this account. Only
    the hash is stored; 15 min validity, 5 attempts, single use."""

    __tablename__ = "purchase_link_codes"

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"), index=True)
    email: Mapped[str] = mapped_column(String)
    code_hash: Mapped[str] = mapped_column(String)
    attempts: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
