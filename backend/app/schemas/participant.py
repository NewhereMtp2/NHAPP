from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel


class ParticipantResponse(BaseModel):
    participant_id: uuid.UUID
    display_name: str


class MatchIntentRequest(BaseModel):
    to_participant_id: uuid.UUID
    relationship_type: str  # friend | pro | romantic


class MatchIntentResponse(BaseModel):
    matched: bool
    match_id: uuid.UUID | None = None


class MatchSummary(BaseModel):
    match_id: uuid.UUID
    display_name: str
    event_title: str
    start_at: datetime
    my_type: str
    their_type: str
