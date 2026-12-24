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
from app.core.authz import filter_by_city
from app.core.errors import problem
from app.db.session import get_db
from app.models.organization import Partner
from app.schemas.partner import PartnerResponse
from app.schemas.publisher import PublisherInfo
from app.services.publisher import resolve_publisher

router = APIRouter(tags=["partners"])


@router.get("/brand", response_model=PublisherInfo)
def get_brand(
    _: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PublisherInfo:
    """The NewHere first-party brand identity (name/logo), for its publisher page (ADR-048)."""
    return resolve_publisher(db, None)


@router.get("/partners", response_model=list[PartnerResponse])
def list_partners(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[Partner]:
    stmt = (
        filter_by_city(select(Partner), Partner, current_user)
        .where(Partner.status != "archived")
        .order_by(Partner.name)
    )
    return list(db.execute(stmt).scalars())


@router.get("/partners/{partner_id}", response_model=PartnerResponse)
def get_partner(
    partner_id: uuid.UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Partner:
    partner = db.get(Partner, partner_id)
    # Return 404 (not 403) for another city's row so existence isn't leaked.
    if (
        partner is None
        or partner.status == "archived"
        or not _visible(current_user, partner.city_id)
    ):
        raise problem("partner_not_found")
    return partner


def _visible(current_user: CurrentUser, city_id: uuid.UUID) -> bool:
    return current_user.can_access_all_cities or city_id in current_user.allowed_city_ids
