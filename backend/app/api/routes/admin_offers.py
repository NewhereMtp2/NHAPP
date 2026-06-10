"""Admin/back-office offer broadcast (ADR-026). Admin-only, not subscription-gated."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.analytics import track
from app.core.authz import require_roles
from app.db.session import get_db
from app.schemas.offer import OfferBroadcastRequest, OfferBroadcastResponse
from app.services.offer_broadcasts import broadcast_offer

router = APIRouter(tags=["admin"])

_ADMIN = ("admin", "super_admin")


@router.post("/admin/offers/{offer_id}/broadcast", response_model=OfferBroadcastResponse)
def admin_broadcast_offer(
    offer_id: uuid.UUID,
    body: OfferBroadcastRequest,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> OfferBroadcastResponse:
    broadcast = broadcast_offer(db, current_user, offer_id, body)
    track(
        "offer_broadcast_sent",
        {
            "offer_id": str(offer_id),
            "channel": broadcast.channel,
            "recipient_count": broadcast.recipient_count,
        },
    )
    return OfferBroadcastResponse(
        id=broadcast.id,
        offer_id=broadcast.offer_id,
        channel=broadcast.channel,
        recipient_count=broadcast.recipient_count,
        status=broadcast.status,
    )
