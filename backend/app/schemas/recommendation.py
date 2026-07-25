from __future__ import annotations

import uuid

from pydantic import BaseModel

from app.schemas.event import EventSummary


class RecommendationItem(BaseModel):
    event_id: uuid.UUID
    score: float
    reason: str
    # The full card payload, so Discover renders directly without cross-referencing the paginated
    # GET /events list (ADR-074).
    summary: EventSummary


class RecommendationsResponse(BaseModel):
    items: list[RecommendationItem]
