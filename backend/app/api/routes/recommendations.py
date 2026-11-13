"""Recommendations endpoint (gated app surface)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, get_current_user
from app.core.analytics import track
from app.db.session import get_db
from app.models.event import Event
from app.providers.vectors import VectorIndex, get_vector_index
from app.schemas.recommendation import (
    OfferRecommendationItem,
    OfferRecommendationsResponse,
    RecommendationItem,
    RecommendationsResponse,
)
from app.services.events import build_summary
from app.services.images import cover_urls
from app.services.recommendations import recommend, recommend_offers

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


@router.get("/recommendations/offers", response_model=OfferRecommendationsResponse)
def recommended_offers(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    limit: int = Query(default=6, ge=1, le=30),
) -> OfferRecommendationsResponse:
    """Services & produits matched to the member, shown in Discover next to events (ADR-090)."""
    from app.services.offers import build_summary as build_offer_summary
    from app.services.offers import redeemed_offer_ids

    recos = recommend_offers(db, current_user, limit=limit)
    ids = [r["offer"].id for r in recos]
    redeemed = redeemed_offer_ids(db, current_user.id, ids)
    covers = cover_urls(db, "offer", ids)
    items = []
    for r in recos:
        summary = build_offer_summary(db, r["offer"], redeemed=r["offer"].id in redeemed)
        summary.cover_url = covers.get(summary.id)
        items.append(
            OfferRecommendationItem(
                offer_id=summary.id, score=r["score"], reason=r["reason"], summary=summary
            )
        )
    track("offer_recommendations_served", {"count": len(items)})
    return OfferRecommendationsResponse(items=items)
