"""Provision the local `public.users` row from a verified identity token.

Replaces the Supabase post-signup trigger (ADR-039): GoTrue owns `auth.users`; FastAPI
creates the matching `public.users` row (+ profile + notification prefs) on first sync.
Concurrency-safe (the SPA may call /auth/sync more than once at login): upserts via
INSERT ... ON CONFLICT DO NOTHING so racing requests can't violate the unique key.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.core.analytics import track
from app.core.errors import problem
from app.core.logging import get_logger
from app.core.tenancy import resolve_current_city
from app.models.notification import NotificationPreference
from app.models.user import User, UserProfile

logger = get_logger("app.identity")


def provision_user(db: Session, claims: dict, consent=None) -> User:
    try:
        auth_user_id = uuid.UUID(str(claims.get("sub")))
    except (ValueError, TypeError):
        raise problem("invalid_token", "Invalid subject.") from None

    email = str(claims.get("email") or "").strip()
    # Name from the sign-up form (magic link metadata) or Google's profile scope (ADR-092).
    meta = claims.get("user_metadata") or {}
    given = next(
        (str(meta[k]).strip() for k in ("display_name", "full_name", "name") if meta.get(k)), ""
    )
    display_name = given or (email.split("@")[0] if email else "Membre")

    # Single-active-city tenancy (ADR-057): every account auto-assigns to the active city; no
    # city picker. LATER the active city is resolved from the request host (per-domain).
    city = resolve_current_city(db)

    # Consent gate (ADR-092): an account is only *created* with « 18 ans ou plus » + CGU ticked.
    # Existing accounts (re-login, pre-092 accounts) are never blocked here.
    exists = db.execute(
        select(User.id).where(User.auth_user_id == auth_user_id)
    ).scalar_one_or_none()
    consented = bool(consent and consent.adult_confirmed and consent.terms_accepted)
    if exists is None and not consented:
        # Porte B « 1 clic » (ADR-093): the boxes ticked at the guest purchase count.
        from app.services.guest_purchase import guest_consent_for

        consented = bool(email) and guest_consent_for(db, email)
    if exists is None and not consented:
        raise problem("adult_confirmation_required")
    wanted = (consent.locale if consent else None) or meta.get("locale")
    locale = wanted if wanted in ("fr", "en", "es") else "fr"

    # Idempotent + race-safe insert of the user (column defaults fill id/timestamps). RETURNING
    # tells us whether THIS call created the row (vs a conflict on a repeat /auth/sync), so the
    # welcome email fires exactly once, at first signup.
    created = (
        db.execute(
            pg_insert(User)
            .values(
                auth_user_id=auth_user_id,
                email=email,
                display_name=display_name,
                city_id=city.id,
                locale=locale,
                status="active",
            )
            .on_conflict_do_nothing(index_elements=["auth_user_id"])
            .returning(User.id)
        ).first()
        is not None
    )
    user = db.execute(select(User).where(User.auth_user_id == auth_user_id)).scalar_one()

    if email and user.email != email:
        user.email = email
    # Self-heal accounts provisioned before auto-assignment existed.
    if user.city_id is None:
        user.city_id = city.id
    # Google's profile picture (ADR-092 `profile` scope) seeds an empty avatar; a picture the
    # member uploaded is never overwritten. Pre-existing Google accounts heal at next login.
    picture = next((str(meta[k]).strip() for k in ("avatar_url", "picture") if meta.get(k)), "")
    if not user.avatar_url and picture.startswith("https://"):
        user.avatar_url = picture

    # Profile + notification prefs (PK = user_id), same idempotent pattern.
    db.execute(
        pg_insert(UserProfile)
        .values(user_id=user.id)
        .on_conflict_do_nothing(index_elements=["user_id"])
    )
    db.execute(
        pg_insert(NotificationPreference)
        .values(user_id=user.id)
        .on_conflict_do_nothing(index_elements=["user_id"])
    )
    db.flush()
    logger.info(
        "user_provisioned",
        extra={"extra_fields": {"user_id": str(user.id), "email": email}},
    )
    if created:
        now = datetime.now(UTC)
        user.adult_confirmed_at = now
        user.terms_accepted_at = now
        # Which CGU/CGV versions were accepted, as proof (ADR-103).
        from app.services.legal import record_acceptance

        record_acceptance(db, context="signup", user_id=user.id, email=email)
        # Guest purchases made with this email follow the new account (ADR-092).
        if email:
            from app.services.purchase_linking import attach_guest_purchases

            attached = attach_guest_purchases(db, user, email, source="signup")
        else:
            attached = 0
        method = (claims.get("app_metadata") or {}).get("provider") or "email"
        door = "B" if attached else "A"
        track("signup_completed", {"user_id": str(user.id), "method": method, "door": door})
        if attached:
            from app.services.guest_purchase import apply_referral, first_referral

            apply_referral(user, first_referral(db, email))
            step = getattr(consent, "activation_step", None) or "B-3"
            track(
                "account_activated",
                {"user_id": str(user.id), "step": step, "method": method},
            )
    # Welcome email, exactly once, at first signup (ADR-071). Best-effort — never blocks /auth/sync.
    if created:
        try:
            from app.services.notifications import notify_welcome

            notify_welcome(db, user)
        except Exception:
            logger.warning("welcome_email_failed", exc_info=True)
    return user
