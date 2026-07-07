"""Provision the local `public.users` row from a verified identity token.

Replaces the Supabase post-signup trigger (ADR-039): GoTrue owns `auth.users`; FastAPI
creates the matching `public.users` row (+ profile + notification prefs) on first sync.
Concurrency-safe (the SPA may call /auth/sync more than once at login): upserts via
INSERT ... ON CONFLICT DO NOTHING so racing requests can't violate the unique key.
"""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.core.errors import problem
from app.core.logging import get_logger
from app.core.tenancy import resolve_current_city
from app.models.notification import NotificationPreference
from app.models.user import User, UserProfile

logger = get_logger("app.identity")


def provision_user(db: Session, claims: dict) -> User:
    try:
        auth_user_id = uuid.UUID(str(claims.get("sub")))
    except (ValueError, TypeError):
        raise problem("invalid_token", "Invalid subject.") from None

    email = str(claims.get("email") or "").strip()
    display_name = email.split("@")[0] if email else "Membre"

    # Single-active-city tenancy (ADR-057): every account auto-assigns to the active city; no
    # city picker. LATER the active city is resolved from the request host (per-domain).
    city = resolve_current_city(db)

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
                locale="fr",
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
    # Welcome email, exactly once, at first signup (ADR-071). Best-effort — never blocks /auth/sync.
    if created:
        try:
            from app.services.notifications import notify_welcome

            notify_welcome(db, user)
        except Exception:
            logger.warning("welcome_email_failed", exc_info=True)
    return user
