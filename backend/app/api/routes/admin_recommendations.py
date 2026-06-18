"""Back-office recommendation curation (ADR-067): admin-only. Compute affinity matches per member
(scored), then send the selected ones via the notification layer."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.analytics import track
from app.core.authz import require_roles
from app.db.session import get_db
from app.providers.vectors import VectorIndex, get_vector_index
from app.schemas.admin_recommendation import (
    AdminUserRecommendations,
    SendRecommendationsRequest,
    SendRecommendationsResponse,
)
from app.services.admin_recommendations import compute_recommendations, send_recommendations

router = APIRouter(tags=["admin"])

_ADMIN = ("admin", "super_admin")


@router.post("/admin/recommendations/compute", response_model=list[AdminUserRecommendations])
def admin_compute_recommendations(
    per_user: int = 5,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
    index: VectorIndex = Depends(get_vector_index),
) -> list[AdminUserRecommendations]:
    """Compute the top affinity-matched events per active member of the city (ADR-067)."""
    rows = compute_recommendations(db, index, current_user, per_user=per_user)
    track("admin_recommendations_computed", {"members": len(rows)})
    return [AdminUserRecommendations.model_validate(r) for r in rows]


@router.post("/admin/recommendations/send", response_model=SendRecommendationsResponse)
def admin_send_recommendations(
    body: SendRecommendationsRequest,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> SendRecommendationsResponse:
    """Send the admin-selected (user, event) recommendations (ADR-067). Anti-spam skips re-sends."""
    result = send_recommendations(
        db,
        current_user,
        [(p.user_id, p.event_id) for p in body.pairs],
        respect_antispam=body.respect_antispam,
    )
    track("admin_recommendations_sent", {"sent": result["sent"]})
    return SendRecommendationsResponse.model_validate(result)
