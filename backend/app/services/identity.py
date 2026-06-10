"""Provision the local `public.users` row from a verified identity token.

Replaces the Supabase post-signup trigger (ADR-039): GoTrue owns `auth.users`; FastAPI
creates the matching `public.users` row (+ profile + notification prefs) on first sync.
Idempotent.
"""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.problem import ProblemException
from app.models.notification import NotificationPreference
from app.models.user import User, UserProfile


def provision_user(db: Session, claims: dict) -> User:
    try:
        auth_user_id = uuid.UUID(str(claims.get("sub")))
    except (ValueError, TypeError):
        raise ProblemException(401, "invalid_token", "Unauthorized", "Invalid subject.") from None

    email = str(claims.get("email") or "").strip()
    user = db.execute(select(User).where(User.auth_user_id == auth_user_id)).scalar_one_or_none()
    if user is None:
        display_name = email.split("@")[0] if email else "Membre"
        user = User(
            auth_user_id=auth_user_id,
            email=email,
            display_name=display_name,
            locale="fr",
            status="active",
        )
        db.add(user)
        db.flush()
    elif email and user.email != email:
        user.email = email

    if db.get(UserProfile, user.id) is None:
        db.add(UserProfile(user_id=user.id))
    if db.get(NotificationPreference, user.id) is None:
        db.add(NotificationPreference(user_id=user.id))
    db.flush()
    return user
