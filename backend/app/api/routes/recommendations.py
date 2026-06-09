"""Recommendations endpoint (gated app surface)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, get_current_user
from app.core.analytics import track
from app.db.session import get_db
from app.providers.vectors import VectorIndex, get_vector_index
from app.schemas.recommendation import RecommendationsResponse
from app.services.recommendations import recommend

router = APIRouter(tags=["recommendations"])


@router.get("/recommendations/events", response_model=RecommendationsResponse)
def recommended_events(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    index: VectorIndex = Depends(get_vector_index),
    limit: int = Query(default=10, ge=1, le=50),
) -> RecommendationsResponse:
    items = recommend(db, index, current_user, limit=limit)
    track("recommendations_served", {"count": len(items)})
    return RecommendationsResponse(items=items)
