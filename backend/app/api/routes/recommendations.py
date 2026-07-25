"""Recommendations endpoint (gated app surface)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, get_current_user
from app.core.analytics import track
from app.db.session import get_db
from app.models.event import Event
from app.providers.vectors import VectorIndex, get_vector_index
from app.schemas.recommendation import RecommendationItem, RecommendationsResponse
from app.services.events import build_summary
from app.services.images import cover_urls
from app.services.recommendations import recommend

router = APIRouter(tags=["recommendations"])


@router.get("/recommendations/events", response_model=RecommendationsResponse)
def recommended_events(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    index: VectorIndex = Depends(get_vector_index),
    limit: int = Query(default=10, ge=1, le=50),
) -> RecommendationsResponse:
    recos = recommend(db, index, current_user, limit=limit)
    # Hydrate each recommendation with its full card summary so Discover renders directly, without
    # cross-referencing the paginated GET /events list (ADR-074).
    event_ids = [r["event_id"] for r in recos]
    covers = cover_urls(db, "event", event_ids)
    items: list[RecommendationItem] = []
    for r in recos:
        event = db.get(Event, r["event_id"])
        if event is None:  # a candidate deleted between recommend() and here — skip it
            continue
        summary = build_summary(db, event)
        summary.cover_url = covers.get(summary.id)
        items.append(
            RecommendationItem(
                event_id=r["event_id"], score=r["score"], reason=r["reason"], summary=summary
            )
        )
    track("recommendations_served", {"count": len(items)})
    return RecommendationsResponse(items=items)
