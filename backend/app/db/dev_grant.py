"""Dev helper: grant a platform role to an existing user by email.

Use to make a GoTrue account a NewHere admin during local exploration:
    python -m app.db.dev_grant admin@newhere.io super_admin

The user must have logged in at least once (so POST /auth/sync provisioned the public.users
row). After granting, refresh the SPA so /auth/sync re-reads the role. Dev only.
"""

from __future__ import annotations

import sys

from sqlalchemy import select

from app.db.session import SessionLocal
from app.models.user import User, UserRole


def grant(email: str, role: str = "super_admin") -> None:
    db = SessionLocal()
    try:
        user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
        if user is None:
            print(f"No user with email {email!r}.")
            print("Log in once (so /auth/sync provisions it), then retry.")
            return
        existing = db.execute(
            select(UserRole).where(
                UserRole.user_id == user.id, UserRole.role == role, UserRole.city_id.is_(None)
            )
        ).scalar_one_or_none()
        if existing is None:
            db.add(UserRole(user_id=user.id, role=role, city_id=None))
            db.commit()
            print(f"Granted {role!r} (all cities) to {email}.")
        else:
            print(f"{email} already has {role!r}.")
    finally:
        db.close()


def main() -> None:
    if len(sys.argv) < 2:
        print("usage: python -m app.db.dev_grant <email> [role=super_admin]")
        raise SystemExit(2)
    grant(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "super_admin")


if __name__ == "__main__":
    main()
