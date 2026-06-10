"""Partner portal helpers: which partners a user manages, and their events.

A user manages a partner if they are a member of that partner's organization
(organization_members). Used by the /partner self-service surface.
"""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.authz import assert_same_city
from app.models.event import Event
from app.models.organization import Organization, OrganizationMember, Partner
from app.schemas.partner import PartnerCreate


def create_partner(db: Session, current_user: CurrentUser, body: PartnerCreate) -> Partner:
    assert_same_city(current_user, body.city_id)
    org = Organization(name=body.organization_name or body.name)
    db.add(org)
    db.flush()
    partner = Partner(
        organization_id=org.id,
        city_id=body.city_id,
        name=body.name,
        description=body.description,
        website_url=body.website_url,
    )
    db.add(partner)
    db.flush()
    return partner


def managed_partners(db: Session, user_id: uuid.UUID) -> list[tuple[Partner, str]]:
    rows = db.execute(
        select(Partner, OrganizationMember.role)
        .join(OrganizationMember, OrganizationMember.organization_id == Partner.organization_id)
        .where(OrganizationMember.user_id == user_id)
        .order_by(Partner.name)
    ).all()
    return [(partner, role) for partner, role in rows]


def managed_partner_ids(db: Session, user_id: uuid.UUID) -> set[uuid.UUID]:
    return {p.id for p, _ in managed_partners(db, user_id)}


def list_partner_events(db: Session, user_id: uuid.UUID) -> list[Event]:
    ids = managed_partner_ids(db, user_id)
    if not ids:
        return []
    return list(
        db.execute(
            select(Event).where(Event.partner_id.in_(ids)).order_by(Event.created_at.desc())
        ).scalars()
    )
