"""Partner endpoints — city-scoped reads via filter_by_city, admin-only create.

Demonstrates the deny-by-default + tenant-isolation invariants (ADR-013/014): a user
never sees another city's partners, and only staff may create one.
"""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, get_current_user
from app.core.authz import assert_same_city, filter_by_city, require_roles
from app.core.problem import ProblemException
from app.db.session import get_db
from app.models.organization import Organization, Partner
from app.schemas.partner import PartnerCreate, PartnerResponse

router = APIRouter(tags=["partners"])


@router.get("/partners", response_model=list[PartnerResponse])
def list_partners(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[Partner]:
    stmt = filter_by_city(select(Partner), Partner, current_user).order_by(Partner.name)
    return list(db.execute(stmt).scalars())


@router.get("/partners/{partner_id}", response_model=PartnerResponse)
def get_partner(
    partner_id: uuid.UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Partner:
    partner = db.get(Partner, partner_id)
    # Return 404 (not 403) for another city's row so existence isn't leaked.
    if partner is None or not _visible(current_user, partner.city_id):
        raise ProblemException(404, "not_found", "Not Found", "Partner not found.")
    return partner


@router.post("/admin/partners", response_model=PartnerResponse, status_code=201)
def create_partner(
    body: PartnerCreate,
    current_user: CurrentUser = Depends(require_roles("admin", "super_admin")),
    db: Session = Depends(get_db),
) -> Partner:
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


def _visible(current_user: CurrentUser, city_id: uuid.UUID) -> bool:
    return current_user.can_access_all_cities or city_id in current_user.allowed_city_ids
