"""Profile read/update logic, kept out of the route layer."""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import problem
from app.core.logging import get_logger
from app.models.category import Category, UserCategoryPreference
from app.models.city import City
from app.models.user import ARRIVAL_SITUATIONS, CONTACT_CHANNELS, User, UserProfile
from app.schemas.profile import SUPPORTED_LOCALES, ProfileResponse, ProfileUpdate
from app.services.onboarding import arrival_status

logger = get_logger("app.profile")


def _ensure_profile(db: Session, user_id: uuid.UUID) -> UserProfile:
    profile = db.get(UserProfile, user_id)
    if profile is None:
        profile = UserProfile(user_id=user_id)
        db.add(profile)
        db.flush()
    return profile


def _preferred_slugs(db: Session, user_id: uuid.UUID) -> list[str]:
    stmt = (
        select(Category.slug)
        .join(UserCategoryPreference, UserCategoryPreference.category_id == Category.id)
        .where(UserCategoryPreference.user_id == user_id)
        .order_by(Category.sort_order, Category.slug)
    )
    return list(db.execute(stmt).scalars())


def public_profile(db: Session, user_id: uuid.UUID):
    """The public show-page view of a member (ADR-024). Active accounts only — an anonymized
    (deleted) or missing user is treated as not found."""
    from app.schemas.profile import PublicUserProfile

    user = db.get(User, user_id)
    if user is None or user.status != "active":
        raise problem("user_not_found")
    profile = _ensure_profile(db, user.id)
    return PublicUserProfile(
        id=user.id,
        display_name=user.display_name,
        avatar_url=user.avatar_url,
        bio=user.bio,
        interests=list(profile.interests or []),
        preferred_category_slugs=_preferred_slugs(db, user.id),
    )


def build_response(db: Session, user: User) -> ProfileResponse:
    profile = _ensure_profile(db, user.id)
    return ProfileResponse(
        user_id=user.id,
        display_name=user.display_name,
        avatar_url=user.avatar_url,
        bio=user.bio,
        locale=user.locale,
        city_id=user.city_id,
        interests=list(profile.interests or []),
        spoken_languages=list(profile.spoken_languages or []),
        preferred_category_slugs=_preferred_slugs(db, user.id),
        allow_contact_requests=profile.allow_contact_requests,
        social_visibility=profile.social_visibility,
        arrival_situation=profile.arrival_situation,
        shared_contact_channels=list(profile.shared_contact_channels or []),
        arrival_month=profile.arrival_month,
        arrival_status=arrival_status(profile.arrival_month),
        situations=list(profile.situations or []),
        situation_other=profile.situation_other,
        districts=list(profile.districts or []),
        priority_needs=list(profile.priority_needs or []),
        priority_needs_other=profile.priority_needs_other,
        phone=user.phone,
        whatsapp=user.whatsapp,
        telegram=user.telegram,
        instagram=user.instagram,
    )


def _sync_category_prefs(db: Session, user_id: uuid.UUID, slugs: list[str]) -> None:
    wanted = list(dict.fromkeys(slugs))  # dedupe, keep order
    cats = {
        c.slug: c
        for c in db.execute(
            select(Category).where(Category.slug.in_(wanted), Category.is_active.is_(True))
        ).scalars()
    }
    unknown = [s for s in wanted if s not in cats]
    if unknown:
        raise problem("invalid_category", f"Unknown category slugs: {', '.join(unknown)}")
    db.query(UserCategoryPreference).filter(UserCategoryPreference.user_id == user_id).delete(
        synchronize_session=False
    )
    for slug in wanted:
        db.add(UserCategoryPreference(user_id=user_id, category_id=cats[slug].id))
    db.flush()


def update_profile(db: Session, user: User, body: ProfileUpdate) -> ProfileResponse:
    profile = _ensure_profile(db, user.id)

    if body.locale is not None:
        if body.locale not in SUPPORTED_LOCALES:
            raise problem(
                "invalid_locale", f"Locale must be one of {', '.join(SUPPORTED_LOCALES)}."
            )
        user.locale = body.locale
    if body.display_name is not None:
        user.display_name = body.display_name
    if body.avatar_url is not None:
        user.avatar_url = body.avatar_url or None  # "" clears the picture
    if body.bio is not None:
        user.bio = body.bio or None
    if body.city_slug is not None:
        city = db.execute(select(City).where(City.slug == body.city_slug)).scalar_one_or_none()
        if city is None:
            raise problem("invalid_city")
        user.city_id = city.id
    if body.interests is not None:
        profile.interests = body.interests
    if body.spoken_languages is not None:
        profile.spoken_languages = body.spoken_languages
    if body.allow_contact_requests is not None:
        profile.allow_contact_requests = body.allow_contact_requests
    if body.social_visibility is not None:
        profile.social_visibility = body.social_visibility
    if body.arrival_situation is not None:
        if body.arrival_situation and body.arrival_situation not in ARRIVAL_SITUATIONS:
            raise problem("invalid_arrival_situation")
        profile.arrival_situation = body.arrival_situation or None
    if body.shared_contact_channels is not None:
        unknown = set(body.shared_contact_channels) - set(CONTACT_CHANNELS)
        if unknown:
            raise problem("invalid_contact_channel", f"Unknown: {', '.join(sorted(unknown))}")
        profile.shared_contact_channels = [
            c for c in CONTACT_CHANNELS if c in body.shared_contact_channels
        ]
    for field in ("phone", "whatsapp", "telegram", "instagram"):
        value = getattr(body, field)
        if value is not None:
            setattr(user, field, value or None)  # "" clears the channel
    if body.preferred_category_slugs is not None:
        _sync_category_prefs(db, user.id, body.preferred_category_slugs)

    db.flush()
    logger.info("profile_updated", extra={"extra_fields": {"user_id": str(user.id)}})
    return build_response(db, user)
