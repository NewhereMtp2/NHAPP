"""Beta intake questionnaire (ADR-090)."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field


class BetaSurveyIn(BaseModel):
    # Free-form so the questionnaire can evolve without a migration; size-capped server-side.
    answers: dict[str, Any] = Field(default_factory=dict)


class BetaSurveyOut(BaseModel):
    answers: dict[str, Any]
    updated_at: datetime


class AdminBetaSurveyRow(BaseModel):
    user_id: uuid.UUID
    display_name: str
    email: str
    locale: str
    answers: dict[str, Any]
    created_at: datetime
