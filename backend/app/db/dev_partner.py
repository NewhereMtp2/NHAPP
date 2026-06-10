"""Dev helper: make an existing user a partner_admin of a (new or existing) partner.

    python -m app.db.dev_partner partner@example.com

The user must have logged in once (so /auth/sync provisioned the public.users row). Creates
an organization + partner in Montpellier and a partner_admin membership if the user manages
none yet. Idempotent. Dev only.
"""

from __future__ import annotations

import sys

from sqlalchemy import select

from app.db.session import SessionLocal
from app.models.city import City
from app.models.organization import Organization, OrganizationMember, Partner
from app.models.user import User
from app.services.partner import managed_partners


def setup_partner(email: str) -> None:
    db = SessionLocal()
    try:
        user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
        if user is None:
            print(f"No user with email {email!r}.")
            print("Log in once (so /auth/sync provisions it), then retry.")
            return
        if managed_partners(db, user.id):
            print(f"{email} already manages a partner.")
            return
        city = db.execute(select(City).where(City.slug == "montpellier")).scalar_one_or_none()
        if city is None:
            print("No Montpellier city — run `make seed` first.")
            return

        org = Organization(name=f"{email} Org", type="partner")
        db.add(org)
        db.flush()
        db.add(OrganizationMember(organization_id=org.id, user_id=user.id, role="partner_admin"))
        if user.city_id is None:
            user.city_id = city.id  # home city defaults to the partner's city
        partner = Partner(
            organization_id=org.id,
            city_id=city.id,
            name=f"{email.split('@')[0]} Events",
            status="active",
        )
        db.add(partner)
        db.commit()
        print(f"{email} is now partner_admin of {partner.name!r} (Montpellier).")
    finally:
        db.close()


def main() -> None:
    if len(sys.argv) < 2:
        print("usage: python -m app.db.dev_partner <email>")
        raise SystemExit(2)
    setup_partner(sys.argv[1])


if __name__ == "__main__":
    main()
