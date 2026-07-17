from __future__ import annotations

from pydantic import BaseModel, Field


class ModerationReject(BaseModel):
    """Admin rejection of a partner event/offer (ADR-072); the reason is shown to the partner."""

    reason: str = Field(min_length=1, max_length=1000)
