"""Token-scoped matching surface for anonymous attendees (ADR-024).

A scoped, expiring magic-link token (emailed post-event) is the only credential here — no account,
and the subscription gate is bypassed (ADR-016 exception). The surface is limited to: see the
occurrence's other matchable participants, and express a typed match intent. Nothing else of the
app/user data is exposed.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.analytics import track
from app.db.session import get_db
from app.schemas.participant import (
    MatchAccessView,
    MatchIntentRequest,
    MatchIntentResponse,
    ParticipantResponse,
)
from app.services.matching import (
    avatar_of,
    create_intent_for_participant,
    matched_user_ids_elsewhere,
    my_intents,
    my_matched_participant_ids,
    participants_for_token,
    resolve_match_token,
)

router = APIRouter(tags=["match-access"])


@router.get("/match/access", response_model=MatchAccessView)
def match_access(
    token: str = Query(...),
    db: Session = Depends(get_db),
) -> MatchAccessView:
    me, others = participants_for_token(db, token)
    intents = my_intents(db, me)
    matched_ids = my_matched_participant_ids(db, me)
    matched_users_elsewhere = matched_user_ids_elsewhere(db, me)
    return MatchAccessView(
        participant_id=me.id,
        display_name=me.display_name,
        occurrence_id=me.occurrence_id,
        participants=[
            ParticipantResponse(
                participant_id=p.id,
                user_id=p.user_id,
                display_name=p.display_name,
                avatar_url=avatar_of(db, p),
                my_intent=intents.get(p.id),
                matched=p.id in matched_ids,
                already_matched=p.user_id is not None and p.user_id in matched_users_elsewhere,
            )
            for p in others
        ],
    )


@router.post("/match/access/match-intents", response_model=MatchIntentResponse)
def match_access_intent(
    body: MatchIntentRequest,
    token: str = Query(...),
    db: Session = Depends(get_db),
) -> MatchIntentResponse:
    me = resolve_match_token(db, token)
    matched, match = create_intent_for_participant(
        db, me, body.to_participant_id, body.relationship_type
    )
    track(
        "match_intent", {"occurrence_id": str(me.occurrence_id), "matched": matched, "anon": True}
    )
    return MatchIntentResponse(matched=matched, match_id=match.id if match else None)
