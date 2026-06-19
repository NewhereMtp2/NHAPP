from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel


class Attendee(BaseModel):
    participant_id: uuid.UUID
    user_id: uuid.UUID | None = None  # account → profile link; None = anonymous
    access: str  # 'free' | 'paid'
    name: str | None
    avatar_url: str | None = None  # account attendee's profile picture
    email: str | None
    attendance_status: str
    checkin_method: str | None  # 'qr' | 'manual' | None
    checked_in_at: datetime | None


class OccurrenceOption(BaseModel):
    id: uuid.UUID
    start_at: datetime
    registered_count: int


class ManageOccurrence(BaseModel):
    occurrence_id: uuid.UUID
    event_title: str
    start_at: datetime
    occurrences: list[OccurrenceOption]
    checkin_code: str | None
    checkin_url: str
    qr_svg: str  # data: URL (SVG) of the check-in QR
    registered_count: int
    attended_count: int
    attendees: list[Attendee]


class AttendanceMark(BaseModel):
    participant_id: uuid.UUID
    status: str  # 'attended' | 'no_show'
