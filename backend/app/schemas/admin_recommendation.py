"""Back-office recommendation curation (ADR-067): compute affinity matches per member, review with
scores, send the selected ones. Built on the M4 reco engine; send reuses the notification layer."""

from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, Field


class AdminRecommendationItem(BaseModel):
    event_id: uuid.UUID
    title: str
    next_start_at: datetime | None = None
    score: float  # Qdrant cosine (0..1); higher = stronger affinity match
    reason: str
    already_sent: bool = False  # recommended to this user within the anti-spam window


class AdminUserRecommendations(BaseModel):
    user_id: uuid.UUID
    display_name: str
    email: str
    categories: list[str] = Field(default_factory=list)  # the member's category prefs (slugs)
    interests: list[str] = Field(default_factory=list)  # free-text affinity signals (ADR-019)
    items: list[AdminRecommendationItem] = Field(default_factory=list)


class RecommendationPair(BaseModel):
    user_id: uuid.UUID
    event_id: uuid.UUID


class SendRecommendationsRequest(BaseModel):
    pairs: list[RecommendationPair]
    respect_antispam: bool = True


class SkippedPair(BaseModel):
    user_id: uuid.UUID
    event_id: uuid.UUID
    reason: str


class SendRecommendationsResponse(BaseModel):
    sent: int
    skipped: list[SkippedPair] = Field(default_factory=list)
