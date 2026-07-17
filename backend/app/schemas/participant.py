from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, Field


class ParticipantResponse(BaseModel):
    participant_id: uuid.UUID
    user_id: uuid.UUID | None = None  # account → links to their profile; None = anonymous
    display_name: str
    avatar_url: str | None = None  # account participant's profile picture (ADR-024)
    # What the caller already expressed toward them: the choice is standing and changeable,
    # so the UI restores it instead of starting blank on every mount.
    my_intent: str | None = None  # friend | pro | romantic; None = not chosen yet
    matched: bool = False  # reciprocal → already a match on THIS occurrence
    # These two accounts already matched on a PREVIOUS event → don't propose re-matching (ADR-024).
    already_matched: bool = False


class EventRatingRequest(BaseModel):
    rating: int = Field(ge=1, le=5)  # optional 1-5 (ADR-027)
    comment: str | None = None


class EventRatingResponse(BaseModel):
    occurrence_id: uuid.UUID
    rating: int
    comment: str | None


class MatchAccessView(BaseModel):
    """What an anonymous attendee sees through their match-only magic link (ADR-024)."""

    participant_id: uuid.UUID
    display_name: str
    occurrence_id: uuid.UUID
    participants: list[ParticipantResponse]


class MatchableRequest(BaseModel):
    opt_in: bool  # appear in this event's match list (per-event choice, ADR-024)


class MatchableResponse(BaseModel):
    occurrence_id: uuid.UUID
    is_matchable: bool


class MatchIntentRequest(BaseModel):
    to_participant_id: uuid.UUID
    relationship_type: str  # friend | pro | romantic


class MatchIntentResponse(BaseModel):
    matched: bool
    match_id: uuid.UUID | None = None


class MatchInvitesResponse(BaseModel):
    sent: int  # number of anonymous attendees emailed a match-only magic link (ADR-024)


class ReportRequest(BaseModel):
    reason: str
    details: str | None = None


class AdminReport(BaseModel):
    id: uuid.UUID
    reporter_email: str
    reported_email: str
    reason: str
    details: str | None
    status: str
    created_at: datetime


class MatchContact(BaseModel):
    """Contact channels revealed by a match (ADR-024); only filled channels are present."""

    phone: str | None = None
    whatsapp: str | None = None
    telegram: str | None = None
    instagram: str | None = None
    email: str | None = None  # anonymous match's contact


class MatchSummary(BaseModel):
    match_id: uuid.UUID
    user_id: uuid.UUID | None = None  # the matched person's account → profile link (None = anon)
    display_name: str
    avatar_url: str | None = None  # the matched person's profile picture (ADR-024)
    event_title: str
    start_at: datetime
    # The single type shown to the caller (ADR-024): the shared type on a perfect agreement,
    # else "friend". The other person's actual choice is never sent to the client.
    display_type: str
    contact: MatchContact = MatchContact()
