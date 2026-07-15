from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel


class RegistrationResponse(BaseModel):
    id: uuid.UUID
    occurrence_id: uuid.UUID
    status: str
    attendance_status: str
    checked_in_at: datetime | None
    checkin_method: str | None


class MyRegistration(BaseModel):
    occurrence_id: uuid.UUID
    event_id: uuid.UUID
    event_slug: str
    event_title: str
    start_at: datetime
    status: str
    attendance_status: str
    access: str  # free | paid
    is_matchable: bool
    # The rating already given (ADR-027), so the prompt reflects it instead of asking again.
    event_rating: int | None = None
    event_rating_comment: str | None = None


class RegisterRequest(BaseModel):
    match_opt_in: bool = False  # opt into post-event matching (ADR-024)


class CheckInRequest(BaseModel):
    checkin_code: str
