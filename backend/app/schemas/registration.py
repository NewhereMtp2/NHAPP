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


class CheckInRequest(BaseModel):
    checkin_code: str


class AttendanceRequest(BaseModel):
    registration_id: uuid.UUID
    status: str  # 'attended' | 'no_show'
