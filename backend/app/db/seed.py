"""Idempotent seed helpers for local/dev (ADR-019 taxonomy + dev fixtures).

Everything here is safe to run repeatedly (upsert by natural key). auth_user_id is
derived deterministically from the email (uuid5) so dev JWTs stay stable across reseeds.
Run with: `python -m app.db.seed`.
"""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.category import Category
from app.models.city import City
from app.models.organization import Organization, OrganizationMember, Partner
from app.models.user import User, UserProfile, UserRole

_AUTH_NS = uuid.UUID("00000000-0000-0000-0000-00000000d3f0")  # stable dev namespace


def _auth_id(email: str) -> uuid.UUID:
    return uuid.uuid5(_AUTH_NS, email)


# Controlled taxonomy — stable slugs shared by events and user prefs.
CATEGORY_SEED: list[tuple[str, str]] = [
    ("concert", "Concert"),
    ("networking", "Networking"),
    ("sport", "Sport"),
    ("outdoor", "Plein air"),
    ("food", "Food & drink"),
    ("art", "Art & culture"),
    ("tech", "Tech"),
    ("lgbt", "LGBTQ+"),
    ("family", "Famille"),
    ("nightlife", "Nightlife"),
]


def seed_categories(db: Session) -> list[Category]:
    """Insert any missing categories; return the full active set in display order."""
    existing = {c.slug: c for c in db.execute(select(Category)).scalars()}
    for order, (slug, label) in enumerate(CATEGORY_SEED):
        cat = existing.get(slug)
        if cat is None:
            db.add(Category(slug=slug, label=label, sort_order=order, is_active=True))
        else:
            cat.label = label
            cat.sort_order = order
    db.flush()
    return list(db.execute(select(Category).order_by(Category.sort_order)).scalars())


def seed_city(db: Session) -> City:
    city = db.execute(select(City).where(City.slug == "montpellier")).scalar_one_or_none()
    if city is None:
        city = City(
            slug="montpellier",
            name="Montpellier",
            country_code="FR",
            timezone="Europe/Paris",
            latitude=43.6109,
            longitude=3.8772,
            is_active=True,
        )
        db.add(city)
        db.flush()
    return city


def _upsert_user(
    db: Session, email: str, display_name: str, city_id: uuid.UUID | None, locale: str = "fr"
) -> User:
    user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if user is None:
        user = User(
            auth_user_id=_auth_id(email),
            email=email,
            display_name=display_name,
            city_id=city_id,
            locale=locale,
            status="active",
        )
        db.add(user)
        db.flush()
        db.add(UserProfile(user_id=user.id))
        db.flush()
    return user


def _ensure_role(db: Session, user: User, role: str, city_id: uuid.UUID | None) -> None:
    exists = db.execute(
        select(UserRole).where(
            UserRole.user_id == user.id, UserRole.role == role, UserRole.city_id == city_id
        )
    ).scalar_one_or_none()
    if exists is None:
        db.add(UserRole(user_id=user.id, role=role, city_id=city_id))
        db.flush()


def seed_dev(db: Session) -> dict[str, object]:
    """Create the full local dev fixture set. Idempotent."""
    city = seed_city(db)
    categories = seed_categories(db)

    member = _upsert_user(db, "user@newhere.io", "Membre Démo", city.id)
    admin = _upsert_user(db, "admin@newhere.io", "Admin Démo", city.id)
    _ensure_role(db, admin, "super_admin", None)
    partner_admin = _upsert_user(db, "partner@newhere.io", "Partenaire Démo", city.id)

    org = db.execute(
        select(Organization).where(Organization.name == "Montpellier Events Co")
    ).scalar_one_or_none()
    if org is None:
        org = Organization(name="Montpellier Events Co", type="partner")
        db.add(org)
        db.flush()
    membership = db.execute(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == org.id,
            OrganizationMember.user_id == partner_admin.id,
        )
    ).scalar_one_or_none()
    if membership is None:
        db.add(
            OrganizationMember(
                organization_id=org.id, user_id=partner_admin.id, role="partner_admin"
            )
        )
        db.flush()
    partner = db.execute(
        select(Partner).where(Partner.organization_id == org.id, Partner.city_id == city.id)
    ).scalar_one_or_none()
    if partner is None:
        partner = Partner(
            organization_id=org.id,
            city_id=city.id,
            name="Montpellier Events Co",
            description="Partenaire de démonstration.",
            status="active",
        )
        db.add(partner)
        db.flush()

    return {
        "city": city,
        "categories": categories,
        "member": member,
        "admin": admin,
        "partner_admin": partner_admin,
        "partner": partner,
    }


def main() -> None:
    from app.db.session import SessionLocal

    db = SessionLocal()
    try:
        result = seed_dev(db)
        db.commit()
        city = result["city"]
        print(f"Seeded city={city.slug!r} with users: user@/admin@/partner@newhere.io")  # type: ignore[attr-defined]
    finally:
        db.close()


if __name__ == "__main__":
    main()
