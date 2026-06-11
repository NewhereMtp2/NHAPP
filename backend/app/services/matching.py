"""Post-event matching foundations (ADR-024/047).

Attendance is the gate: when a registration is marked `attended`, the attendee is materialized as
an `event_participants` row (the canonical per-occurrence identity that unifies accounts and
anonymous holders). `is_matchable` carries the registration's opt-in. The post-event match list
for an occurrence shows the *other* matchable participants — and only to a caller who is themselves
a matchable participant of that occurrence (you must be in the room and opted in to see it).
"""

from __future__ import annotations

import secrets
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.config import get_settings
from app.core.errors import problem
from app.core.logging import get_logger
from app.models.match import RELATIONSHIP_TYPES, Match, MatchAccessToken, MatchIntent
from app.models.participant import EventParticipant
from app.models.registration import EventRegistration
from app.models.user import User

logger = get_logger("app.matching")

# Post-event window during which an anonymous attendee can reach the matching surface (ADR-024).
MATCH_TOKEN_TTL = timedelta(days=30)


def match_access_url(token: str) -> str:
    return f"{get_settings().app_url}/match?token={token}"


_MATCH_TITLE = {
    "fr": "Nouvelle connexion !",
    "en": "New match!",
    "es": "¡Nueva conexión!",
}
_MATCH_BODY = {
    "fr": "Vous avez une nouvelle connexion suite à un événement : {name}.",
    "en": "You have a new match from an event: {name}.",
    "es": "Tienes una nueva conexión de un evento: {name}.",
}


def _participant_name(reg: EventRegistration) -> str:
    if reg.holder_name:
        return reg.holder_name
    if reg.email:
        return reg.email.split("@")[0]
    return "Participant"


def sync_participant_on_attendance(db: Session, reg: EventRegistration) -> None:
    """Keep the participant row in sync with a registration's attendance.

    attended → upsert a participant (carrying user_id, display name, opt-in); any other status →
    remove a previously created participant. Idempotent and safe to call on every transition.
    """
    existing = db.execute(
        select(EventParticipant).where(
            EventParticipant.occurrence_id == reg.occurrence_id,
            EventParticipant.source == "registration",
            EventParticipant.source_id == reg.id,
        )
    ).scalar_one_or_none()

    if reg.attendance_status != "attended":
        if existing is not None:
            db.delete(existing)
            db.flush()
        return

    if existing is None:
        db.add(
            EventParticipant(
                occurrence_id=reg.occurrence_id,
                user_id=reg.user_id,
                display_name=_participant_name(reg),
                source="registration",
                source_id=reg.id,
                is_matchable=reg.match_opt_in,
            )
        )
    else:
        existing.user_id = reg.user_id
        existing.display_name = _participant_name(reg)
        existing.is_matchable = reg.match_opt_in
    db.flush()
    logger.info(
        "participant_synced",
        extra={
            "extra_fields": {
                "occurrence_id": str(reg.occurrence_id),
                "registration_id": str(reg.id),
                "is_matchable": reg.match_opt_in,
            }
        },
    )


def _caller_participant(
    db: Session, current_user: CurrentUser, occurrence_id: uuid.UUID
) -> EventParticipant:
    me = db.execute(
        select(EventParticipant).where(
            EventParticipant.occurrence_id == occurrence_id,
            EventParticipant.user_id == current_user.id,
        )
    ).scalar_one_or_none()
    if me is None or not me.is_matchable:
        raise problem("not_a_participant")
    return me


def _others_of(db: Session, me: EventParticipant) -> list[EventParticipant]:
    """Other matchable participants of `me`'s occurrence (excluding `me` and blocked users)."""
    from app.services.moderation import blocked_user_ids

    others = list(
        db.execute(
            select(EventParticipant)
            .where(
                EventParticipant.occurrence_id == me.occurrence_id,
                EventParticipant.is_matchable.is_(True),
                EventParticipant.id != me.id,
            )
            .order_by(EventParticipant.created_at)
        ).scalars()
    )
    if me.user_id is not None:
        blocked = blocked_user_ids(db, me.user_id)
        others = [p for p in others if p.user_id not in blocked]
    return others


def list_participants(
    db: Session, current_user: CurrentUser, occurrence_id: uuid.UUID
) -> list[EventParticipant]:
    """Other matchable participants of the occurrence, for the caller (who must be one too)."""
    return _others_of(db, _caller_participant(db, current_user, occurrence_id))


def participants_for_token(
    db: Session, token: str
) -> tuple[EventParticipant, list[EventParticipant]]:
    """The token holder's participant + the other matchable participants of their occurrence."""
    me = resolve_match_token(db, token)
    return me, _others_of(db, me)


def resolve_match_token(db: Session, token: str) -> EventParticipant:
    """Resolve a scoped match-only magic-link token to its participant (ADR-024). Rejects an
    unknown/expired token or a participant that is no longer matchable."""
    row = db.execute(
        select(MatchAccessToken).where(MatchAccessToken.token == token)
    ).scalar_one_or_none()
    if row is None or row.expires_at <= datetime.now(UTC):
        raise problem("invalid_match_token")
    me = db.get(EventParticipant, row.event_participant_id)
    if me is None or not me.is_matchable:
        raise problem("invalid_match_token")
    return me


def _participant_email(db: Session, participant: EventParticipant) -> str | None:
    """The contact email for an anonymous participant — from their registration (ticket later)."""
    if participant.source == "registration":
        reg = db.get(EventRegistration, participant.source_id)
        return reg.email if reg else None
    return None


def issue_match_invites(db: Session, occurrence_id: uuid.UUID) -> int:
    """For each anonymous matchable participant of the occurrence without an active token, issue a
    scoped match-only magic-link token and email it (dev_email → Mailpit). Returns the count sent.
    Account participants reach matching through the app, so they are skipped here (ADR-024)."""
    from app.providers.notifications import get_notification_provider
    from app.services.email_render import render_email

    now = datetime.now(UTC)
    participants = db.execute(
        select(EventParticipant).where(
            EventParticipant.occurrence_id == occurrence_id,
            EventParticipant.user_id.is_(None),
            EventParticipant.is_matchable.is_(True),
        )
    ).scalars()

    sent = 0
    for p in participants:
        active = db.execute(
            select(MatchAccessToken.id).where(
                MatchAccessToken.event_participant_id == p.id,
                MatchAccessToken.expires_at > now,
            )
        ).first()
        if active is not None:
            continue
        email = _participant_email(db, p)
        if not email:
            continue
        tok = MatchAccessToken(
            token=secrets.token_urlsafe(24),
            event_participant_id=p.id,
            email=email,
            expires_at=now + MATCH_TOKEN_TTL,
        )
        db.add(tok)
        db.flush()
        url = match_access_url(tok.token)
        html = render_email(
            "match_invitation",
            "fr",
            {
                "title": "Vos rencontres NewHere",
                "body": f"Retrouvez les participants de l'événement : {url}",
                "match_url": url,
            },
        )
        get_notification_provider().send(
            channel="email",
            to=email,
            title="Vos rencontres NewHere",
            body=f"Retrouvez les participants de l'événement : {url}",
            html=html,
        )
        sent += 1

    logger.info(
        "match_invites_issued",
        extra={"extra_fields": {"occurrence_id": str(occurrence_id), "count": sent}},
    )
    return sent


def rate_event(
    db: Session,
    current_user: CurrentUser,
    occurrence_id: uuid.UUID,
    rating: int,
    comment: str | None = None,
) -> EventParticipant:
    """A checked-in participant rates the occurrence 1-5 (ADR-027). Stored on their
    `event_participants` row; matching opt-in is not required to rate."""
    me = db.execute(
        select(EventParticipant).where(
            EventParticipant.occurrence_id == occurrence_id,
            EventParticipant.user_id == current_user.id,
        )
    ).scalar_one_or_none()
    if me is None:
        raise problem("not_a_participant", "You must have attended this occurrence to rate it.")
    me.event_rating = rating
    if comment is not None:
        me.event_rating_comment = comment
    db.flush()
    logger.info(
        "event_rated",
        extra={
            "extra_fields": {
                "occurrence_id": str(occurrence_id),
                "participant_id": str(me.id),
                "rating": rating,
            }
        },
    )
    return me


def list_user_matches(db: Session, current_user: CurrentUser) -> list[dict]:
    """The current user's matches across every occurrence, newest first, with the other person's
    name, the event, and the relationship type each side expressed."""
    from app.models.event import Event, EventOccurrence

    my_pids = set(
        db.execute(
            select(EventParticipant.id).where(EventParticipant.user_id == current_user.id)
        ).scalars()
    )
    if not my_pids:
        return []

    rows = db.execute(
        select(Match, EventOccurrence.start_at, Event.title)
        .join(EventOccurrence, EventOccurrence.id == Match.occurrence_id)
        .join(Event, Event.id == EventOccurrence.event_id)
        .where(
            Match.status == "matched",
            (Match.participant_a_id.in_(my_pids)) | (Match.participant_b_id.in_(my_pids)),
        )
        .order_by(Match.matched_at.desc())
    ).all()

    out: list[dict] = []
    for match, start_at, event_title in rows:
        i_am_a = match.participant_a_id in my_pids
        other_id = match.participant_b_id if i_am_a else match.participant_a_id
        my_type = match.type_a if i_am_a else match.type_b
        their_type = match.type_b if i_am_a else match.type_a
        other = db.get(EventParticipant, other_id)
        out.append(
            {
                "match_id": match.id,
                "display_name": other.display_name if other else "Participant",
                "event_title": event_title,
                "start_at": start_at,
                "my_type": my_type,
                "their_type": their_type,
            }
        )
    return out


def _notify_match(db: Session, participant: EventParticipant, other_name: str) -> None:
    """Notify an account-linked participant of a new match (localized). Anonymous holders are
    reached via the match-only magic link instead (deferred slice)."""
    if participant.user_id is None:
        return
    user = db.get(User, participant.user_id)
    if user is None:
        return
    from app.services.notifications import create_notification, dispatch

    locale = user.locale if user.locale in _MATCH_TITLE else "fr"
    notif = create_notification(
        db,
        user.id,
        type="match",
        channel="email",
        title=_MATCH_TITLE[locale],
        body=_MATCH_BODY[locale].format(name=other_name),
        payload={"match_with": other_name},
    )
    dispatch(db, notif, user)


def create_match_intent(
    db: Session,
    current_user: CurrentUser,
    occurrence_id: uuid.UUID,
    to_participant_id: uuid.UUID,
    relationship_type: str,
) -> tuple[bool, Match | None]:
    """Account caller: resolve the caller's participant, then record the intent."""
    me = _caller_participant(db, current_user, occurrence_id)
    return create_intent_for_participant(db, me, to_participant_id, relationship_type)


def create_intent_for_participant(
    db: Session,
    me: EventParticipant,
    to_participant_id: uuid.UUID,
    relationship_type: str,
) -> tuple[bool, Match | None]:
    """Record `me`'s typed intent toward another participant of the same occurrence. If the reverse
    intent exists, create the reciprocal match and notify both sides. Returns (matched, match).
    Shared by the account surface and the token-scoped anonymous surface (ADR-024)."""
    if relationship_type not in RELATIONSHIP_TYPES:
        raise problem("invalid_relationship_type")
    occurrence_id = me.occurrence_id

    target = db.get(EventParticipant, to_participant_id)
    if (
        target is None
        or target.occurrence_id != occurrence_id
        or not target.is_matchable
        or target.id == me.id
    ):
        raise problem("invalid_match_target")
    # Can't act on someone in a block relationship with you (either direction).
    if me.user_id is not None and target.user_id is not None:
        from app.services.moderation import blocked_user_ids

        if target.user_id in blocked_user_ids(db, me.user_id):
            raise problem("invalid_match_target", "This participant is unavailable.")

    intent = db.execute(
        select(MatchIntent).where(
            MatchIntent.occurrence_id == occurrence_id,
            MatchIntent.from_participant_id == me.id,
            MatchIntent.to_participant_id == target.id,
        )
    ).scalar_one_or_none()
    if intent is None:
        intent = MatchIntent(
            occurrence_id=occurrence_id,
            from_participant_id=me.id,
            to_participant_id=target.id,
            relationship_type=relationship_type,
        )
        db.add(intent)
    else:
        intent.relationship_type = relationship_type
    db.flush()

    reverse = db.execute(
        select(MatchIntent).where(
            MatchIntent.occurrence_id == occurrence_id,
            MatchIntent.from_participant_id == target.id,
            MatchIntent.to_participant_id == me.id,
        )
    ).scalar_one_or_none()

    logger.info(
        "match_intent_recorded",
        extra={
            "extra_fields": {
                "occurrence_id": str(occurrence_id),
                "from_participant_id": str(me.id),
                "to_participant_id": str(target.id),
                "reciprocal": reverse is not None,
            }
        },
    )
    if reverse is None:
        return False, None

    # Reciprocal: store the pair canonically (a < b as text) with each side's expressed type.
    if str(me.id) < str(target.id):
        a, b, type_a, type_b = me, target, relationship_type, reverse.relationship_type
    else:
        a, b, type_a, type_b = target, me, reverse.relationship_type, relationship_type

    match = db.execute(
        select(Match).where(
            Match.occurrence_id == occurrence_id,
            Match.participant_a_id == a.id,
            Match.participant_b_id == b.id,
        )
    ).scalar_one_or_none()
    if match is not None:
        return True, match  # already matched (idempotent re-intent)

    match = Match(
        occurrence_id=occurrence_id,
        participant_a_id=a.id,
        participant_b_id=b.id,
        type_a=type_a,
        type_b=type_b,
        status="matched",
    )
    db.add(match)
    db.flush()
    _notify_match(db, a, b.display_name)
    _notify_match(db, b, a.display_name)
    logger.info(
        "match_created",
        extra={
            "extra_fields": {
                "match_id": str(match.id),
                "occurrence_id": str(occurrence_id),
                "participant_a_id": str(a.id),
                "participant_b_id": str(b.id),
            }
        },
    )
    return True, match
