from __future__ import annotations

import uuid

from pydantic import BaseModel

from app.schemas.event import EventSummary
from app.schemas.offer import OfferSummary


class RecommendationItem(BaseModel):
    event_id: uuid.UUID
    score: float
    reason: str
    # The full card payload, so Discover renders directly without cross-referencing the paginated
    # GET /events list (ADR-074).
    summary: EventSummary


class RecommendationsResponse(BaseModel):
    items: list[RecommendationItem]


class OfferRecommendationItem(BaseModel):
    """A Service & Produit matched to the member, for Discover (ADR-090)."""

    offer_id: uuid.UUID
    score: float
    reason: str
    summary: OfferSummary


class OfferRecommendationsResponse(BaseModel):
    items: list[OfferRecommendationItem]
