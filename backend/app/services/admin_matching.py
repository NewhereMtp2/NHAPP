"""Admin back-office: matching observability — funnel per event + member matches (ADR-055).

Read-only, city-scoped via occurrence → event. The per-event funnel shows participants → matchable →
intents → mutual matches; the member view lists each reciprocal match (typed, account vs anonymous).
"""

from __future__ import annotations

from datetime import UTC, datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.models.event import Event, EventOccurrence
from app.models.match import Match, MatchIntent
from app.models.participant import EventParticipant
from app.schemas.admin_backoffice import MemberMatchRow, OccurrenceMatchStats
from app.services.admin_metrics import _restrict, scoped_city_ids
from app.services.matching import displayed_match_type


def occurrence_match_stats(
    db: Session, user: CurrentUser, *, limit: int = 50
) -> list[OccurrenceMatchStats]:
    now = datetime.now(UTC)
    cids = scoped_city_ids(user)
    occ_ids = list(
        db.execute(
            _restrict(
                select(EventParticipant.occurrence_id)
                .join(EventOccurrence, EventOccurrence.id == EventParticipant.occurrence_id)
                .join(Event, Event.id == EventOccurrence.event_id),
                Event.city_id,
                cids,
            ).distinct()
        ).scalars()
    )
    rows: list[OccurrenceMatchStats] = []
    for occ_id in occ_ids:
        occ = db.get(EventOccurrence, occ_id)
        event = db.get(Event, occ.event_id) if occ else None
        if occ is None or event is None:
            continue
        participants = int(
            db.scalar(select(func.count()).where(EventParticipant.occurrence_id == occ_id)) or 0
        )
        matchable = int(
            db.scalar(
                select(func.count()).where(
                    EventParticipant.occurrence_id == occ_id,
                    EventParticipant.is_matchable.is_(True),
                )
            )
            or 0
        )
        intents = int(
            db.scalar(select(func.count()).where(MatchIntent.occurrence_id == occ_id)) or 0
        )
        matches = int(db.scalar(select(func.count()).where(Match.occurrence_id == occ_id)) or 0)
        # Prompt eligibility = matchable AND attended; `prompted` counts those already emailed.
        eligible = (
            EventParticipant.occurrence_id == occ_id,
            EventParticipant.is_matchable.is_(True),
            EventParticipant.attendance_status == "attended",
        )
        matchable_attended = int(db.scalar(select(func.count()).where(*eligible)) or 0)
        prompted = int(
            db.scalar(
                select(func.count()).where(*eligible, EventParticipant.prompted_at.is_not(None))
            )
            or 0
        )
        last_prompted_at = db.scalar(
            select(func.max(EventParticipant.prompted_at)).where(*eligible)
        )
        effective_end = occ.end_at or occ.start_at
        rows.append(
            OccurrenceMatchStats(
                occurrence_id=occ_id,
                event_title=event.title,
                start_at=occ.start_at,
                participants=participants,
                matchable=matchable,
                intents=intents,
                matches=matches,
                conversion=round(matches / participants, 3) if participants else 0.0,
                matchable_attended=matchable_attended,
                prompted=prompted,
                last_prompted_at=last_prompted_at,
                is_past=effective_end <= now,
            )
        )
    rows.sort(key=lambda r: r.start_at, reverse=True)
    return rows[:limit]


def member_matches(
    db: Session, user: CurrentUser, *, type_filter: str | None = None, limit: int = 50
) -> list[MemberMatchRow]:
    cids = scoped_city_ids(user)
    stmt = (
        select(Match)
        .join(EventOccurrence, EventOccurrence.id == Match.occurrence_id)
        .join(Event, Event.id == EventOccurrence.event_id)
        .order_by(Match.matched_at.desc())
        .limit(limit)
    )
    stmt = _restrict(stmt, Event.city_id, cids)
    # Filter on the DISPLAYED type (ADR-024), not the raw sides: "romantic"/"pro" mean a perfect
    # agreement on that type; "friend" means both-friend OR any mismatch.
    if type_filter in ("romantic", "pro"):
        stmt = stmt.where(Match.type_a == type_filter, Match.type_b == type_filter)
    elif type_filter == "friend":
        stmt = stmt.where(
            ~(
                ((Match.type_a == "romantic") & (Match.type_b == "romantic"))
                | ((Match.type_a == "pro") & (Match.type_b == "pro"))
            )
        )

    rows: list[MemberMatchRow] = []
    for match in db.execute(stmt).scalars():
        a = db.get(EventParticipant, match.participant_a_id)
        b = db.get(EventParticipant, match.participant_b_id)
        occ = db.get(EventOccurrence, match.occurrence_id)
        event = db.get(Event, occ.event_id) if occ else None
        rows.append(
            MemberMatchRow(
                match_id=match.id,
                occurrence_id=match.occurrence_id,
                event_title=event.title if event else "—",
                a_name=a.display_name if a else "—",
                b_name=b.display_name if b else "—",
                a_is_account=bool(a and a.user_id is not None),
                b_is_account=bool(b and b.user_id is not None),
                # Admin-only: the real per-side choices + the type members see (ADR-024).
                type_a=match.type_a,
                type_b=match.type_b,
                display_type=displayed_match_type(match.type_a, match.type_b),
                status=match.status,
                matched_at=match.matched_at,
            )
        )
    return rows
