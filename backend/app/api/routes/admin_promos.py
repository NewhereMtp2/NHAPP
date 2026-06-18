"""Admin promo-code management (ADR-025). Admin-only, not subscription-gated.

Creating a promo mirrors a Stripe coupon (the discount is applied at Checkout); a failed mirror
blocks activation. A minimal CRUD seam — the back-office UI is separate.
"""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.analytics import track
from app.core.authz import require_roles
from app.db.session import get_db
from app.schemas.promo import PromoCreate, PromoResponse
from app.services.promo import create_promo, disable_promo

router = APIRouter(tags=["admin"])

_ADMIN = ("admin", "super_admin")


def _response(promo) -> PromoResponse:  # type: ignore[no-untyped-def]
    return PromoResponse(
        id=promo.id,
        code=promo.code,
        kind=promo.kind,
        discount_type=promo.discount_type,
        discount_value=promo.discount_value,
        currency=promo.currency,
        owner_partner_id=promo.owner_partner_id,
        event_id=promo.event_id,
        max_uses=promo.max_uses,
        used_count=promo.used_count,
        status=promo.status,
        stripe_coupon_id=promo.stripe_coupon_id,
    )


@router.post("/admin/promos", response_model=PromoResponse, status_code=201)
def admin_create_promo(
    body: PromoCreate,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> PromoResponse:
    promo = create_promo(db, current_user, body)
    track("promo_created", {"code": promo.code, "kind": promo.kind})
    return _response(promo)


@router.delete("/admin/promos/{promo_id}", response_model=PromoResponse)
def admin_disable_promo(
    promo_id: uuid.UUID,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> PromoResponse:
    promo = disable_promo(db, current_user, promo_id)
    return _response(promo)
