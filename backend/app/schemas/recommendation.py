from __future__ import annotations

import uuid

from pydantic import BaseModel


class RecommendationItem(BaseModel):
    event_id: uuid.UUID
    score: float
    reason: str


class RecommendationsResponse(BaseModel):
    items: list[RecommendationItem]
