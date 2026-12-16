"""Occurrence-scoped attendee actions: register, cancel, self check-in.
(Organizer manage/manual attendance live in routes/checkin.py.)"""

from __future__ import annotations

import uuid
from typing import Any

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, get_current_user
from app.core.analytics import track
from app.core.authz import require_roles
from app.db.session import get_db
from app.schemas.event import CancelOccurrenceRequest
from app.schemas.participant import (
    BlockUserRequest,
    EventRatingRequest,
    EventRatingResponse,
    MatchableRequest,
    MatchableResponse,
    MatchIntentRequest,
    MatchIntentResponse,
    MatchSummary,
    ParticipantResponse,
    ReportFromMatchesRequest,
    ReportRequest,
)
from app.schemas.registration import (
    CheckInRequest,
    MyRegistration,
    RegisterRequest,
    RegistrationResponse,
)
from app.services.matching import (
    avatar_of,
    create_match_intent,
    list_participants,
    list_user_matches,
    matched_user_ids_elsewhere,
    my_intents,
    my_matched_participant_ids,
    rate_event,
    set_matchable,
)
from app.services.moderation import (
    block_participant,
    block_user,
    report_participant,
    report_user,
)
from app.services.occurrences import cancel_occurrence
from app.services.registration import (
    cancel_registration,
    list_user_registrations,
    register_account,
    self_check_in,
)

router = APIRouter(tags=["occurrences"])


@router.get("/me/registrations", response_model=list[MyRegistration])
def my_registrations(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[MyRegistration]:
    return [MyRegistration(**r) for r in list_user_registrations(db, current_user.id)]


@router.post("/occurrences/{occurrence_id}/register", response_model=RegistrationResponse)
def register(
    occurrence_id: uuid.UUID,
    body: RegisterRequest | None = None,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RegistrationResponse:
    opt_in = body.match_opt_in if body is not None else None
    reg = register_account(db, current_user, occurrence_id, match_opt_in=opt_in)
    track("occurrence_registered", {"occurrence_id": str(occurrence_id)})
    return RegistrationResponse.model_validate(reg, from_attributes=True)


@router.post("/occurrences/{occurrence_id}/participants/{participant_id}/block", status_code=204)
def block(
    occurrence_id: uuid.UUID,
    participant_id: uuid.UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    block_participant(db, current_user, occurrence_id, participant_id)
    track("user_blocked", {"occurrence_id": str(occurrence_id)})


@router.post("/occurrences/{occurrence_id}/participants/{participant_id}/report", status_code=204)
def report(
    occurrence_id: uuid.UUID,
    participant_id: uuid.UUID,
    body: ReportRequest,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    report_participant(db, current_user, occurrence_id, participant_id, body.reason, body.details)
    track("user_reported", {"occurrence_id": str(occurrence_id), "reason": body.reason})


@router.get("/matches", response_model=list[MatchSummary])
def my_matches(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[MatchSummary]:
    return [MatchSummary(**m) for m in list_user_matches(db, current_user)]


@router.post("/matches/block", status_code=204)
def block_from_matches(
    body: BlockUserRequest,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    """Block someone straight from "Rencontres" (ADR-079). Blocking used to require going back
    to the event where you met — the one place you no longer want to visit."""
    block_user(db, current_user, body.user_id)
    track("user_blocked", {"from": "matches"})


@router.post("/matches/report", status_code=204)
def report_from_matches(
    body: ReportFromMatchesRequest,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    """Report someone from "Rencontres" — same admin queue as the participant-list flow."""
    report_user(db, current_user, body.user_id, body.reason, body.details)
    track("user_reported", {"from": "matches", "reason": body.reason})


@router.get("/occurrences/{occurrence_id}/participants", response_model=list[ParticipantResponse])
def participants(
    occurrence_id: uuid.UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ParticipantResponse]:
    me, rows = list_participants(db, current_user, occurrence_id)
    intents = my_intents(db, me)
    matched_ids = my_matched_participant_ids(db, me)
    matched_users_elsewhere = matched_user_ids_elsewhere(db, me)
    return [
        ParticipantResponse(
            participant_id=p.id,
            user_id=p.user_id,
            display_name=p.display_name,
            avatar_url=avatar_of(db, p),
            my_intent=intents.get(p.id),
            matched=p.id in matched_ids,
            already_matched=p.user_id is not None and p.user_id in matched_users_elsewhere,
        )
        for p in rows
    ]


@router.post("/occurrences/{occurrence_id}/rate", response_model=EventRatingResponse)
def rate_occurrence(
    occurrence_id: uuid.UUID,
    body: EventRatingRequest,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> EventRatingResponse:
    participant = rate_event(db, current_user, occurrence_id, body.rating, body.comment)
    track("event_rated", {"occurrence_id": str(occurrence_id), "rating": body.rating})
    return EventRatingResponse(
        occurrence_id=occurrence_id,
        rating=participant.event_rating,
        comment=participant.event_rating_comment,
    )


@router.post("/occurrences/{occurrence_id}/matchable", response_model=MatchableResponse)
def set_matchable_route(
    occurrence_id: uuid.UUID,
    body: MatchableRequest,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MatchableResponse:
    """Per-event opt-in/out of matching, for a free or paid attendee (ADR-024). Turning it on
    carries the B-5 form — interests, languages, context, explicit consent (ADR-095)."""
    participant = set_matchable(
        db,
        current_user,
        occurrence_id,
        body.opt_in,
        interests=body.interests,
        languages=body.languages,
        context=body.context,
        consent=body.consent,
    )
    track("matchable_set", {"occurrence_id": str(occurrence_id), "opt_in": body.opt_in})
    return MatchableResponse(occurrence_id=occurrence_id, is_matchable=participant.is_matchable)


@router.post("/occurrences/{occurrence_id}/match-intents", response_model=MatchIntentResponse)
def match_intent(
    occurrence_id: uuid.UUID,
    body: MatchIntentRequest,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MatchIntentResponse:
    matched, match = create_match_intent(
        db, current_user, occurrence_id, body.to_participant_id, body.relationship_type
    )
    track("match_intent", {"occurrence_id": str(occurrence_id), "matched": matched})
    return MatchIntentResponse(matched=matched, match_id=match.id if match else None)


@router.post(
    "/occurrences/{occurrence_id}/cancel-registration", response_model=RegistrationResponse
)
def cancel(
    occurrence_id: uuid.UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RegistrationResponse:
    reg = cancel_registration(db, current_user, occurrence_id)
    return RegistrationResponse.model_validate(reg, from_attributes=True)


@router.post("/occurrences/{occurrence_id}/cancel")
def cancel_occurrence_endpoint(
    occurrence_id: uuid.UUID,
    body: CancelOccurrenceRequest | None = None,
    current_user: CurrentUser = Depends(require_roles("admin", "super_admin")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Admin: cancel one occurrence — frees capacity, logs the refund list, notifies (ADR-031).
    `partner_caused`: the partner asked for it, so New Here keeps its fee on refunds (ADR-107)."""
    result = cancel_occurrence(
        db, current_user, occurrence_id, partner_caused=bool(body and body.partner_caused)
    )
    track(
        "occurrence_cancelled",
        {"occurrence_id": str(occurrence_id), "refunds": len(result["refunds"])},
    )
    return result


@router.post("/occurrences/{occurrence_id}/check-in", response_model=RegistrationResponse)
def check_in(
    occurrence_id: uuid.UUID,
    body: CheckInRequest,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RegistrationResponse:
    reg = self_check_in(db, current_user, occurrence_id, body.checkin_code)
    track("occurrence_checked_in", {"occurrence_id": str(occurrence_id), "method": "qr"})
    return RegistrationResponse.model_validate(reg, from_attributes=True)
