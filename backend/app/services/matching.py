"""Post-event matching foundations (ADR-024/047).

Attendance is the gate: when a registration is marked `attended`, the attendee is materialized as
an `event_participants` row (the canonical per-occurrence identity that unifies accounts and
anonymous holders). `is_matchable` carries the registration's opt-in. The post-event match list
for an occurrence shows the *other* matchable participants — and only to a caller who is themselves
a matchable participant of that occurrence (you must be in the room and opted in to see it).
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.config import get_settings
from app.core.errors import problem
from app.core.logging import get_logger
from app.models.match import RELATIONSHIP_TYPES, Match, MatchAccessToken, MatchIntent
from app.models.participant import EventParticipant
from app.models.user import DEFAULT_SHARED_CHANNELS, User, UserProfile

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
    "fr": "Félicitations, c'est réciproque ! Vous avez une nouvelle connexion suite à un "
    "événement : {name}. Vous vous êtes proposé une relation {type}. Ses coordonnées sont "
    "indiquées ci-dessous — à vous de faire le premier pas et de convenir d'un prochain moment "
    "ensemble.",
    "en": "Congratulations, it's mutual! You have a new match from an event: {name}. You offered "
    "each other a {type} connection. Their contact details are below — go ahead, make the first "
    "move and plan your next moment together.",
    "es": "¡Enhorabuena, es mutuo! Tienes una nueva conexión de un evento: {name}. Os habéis "
    "propuesto una relación {type}. Sus datos de contacto están más abajo; da el primer paso y "
    "quedad para un próximo momento juntos.",
}

# The relationship type, spelled out in the email. A non-member reads this mail with no app to
# open, so "ami / pro / romantique" has to be in the text itself (client feedback 2026-08-17).
# It is always the *displayed* type (ADR-024): a mismatch reads "ami", and neither side ever
# learns what the other actually asked for.
_MATCH_TYPE_LABEL = {
    "friend": {"fr": "amicale", "en": "friendly", "es": "de amistad"},
    "pro": {"fr": "professionnelle", "en": "professional", "es": "profesional"},
    "romantic": {"fr": "romantique", "en": "romantic", "es": "romántica"},
}


def _match_type_label(match_type: str, locale: str) -> str:
    entry = _MATCH_TYPE_LABEL.get(match_type)
    return entry.get(locale, entry["fr"]) if entry else match_type


def matching_profile(db: Session, user_id: uuid.UUID) -> dict:
    """What the B-5 form already knows (ADR-095): prefilled, never asked twice."""
    from app.models.user import UserProfile

    profile = db.get(UserProfile, user_id)
    return {
        "interests": list(profile.interests or []) if profile else [],
        "languages": list(profile.spoken_languages or []) if profile else [],
        "context": profile.match_context if profile else None,
        "consented": bool(profile and profile.matching_consent_at),
    }


def _apply_matching_form(
    db: Session,
    current_user: CurrentUser,
    *,
    interests: list[str] | None,
    languages: list[str] | None,
    context: str | None,
    consent: bool,
) -> None:
    """Store the B-5 fields (ADR-095). Interests and context live apart; languages feed Q4 of the
    arrival referential with source `matching_b3`. The matching consent is explicit and distinct,
    asked the first time only."""
    from app.models.user import User, UserProfile
    from app.services import onboarding

    profile = db.get(UserProfile, current_user.id)
    if profile is None:
        profile = UserProfile(user_id=current_user.id)
        db.add(profile)
    if profile.matching_consent_at is None:
        if not consent:
            raise problem("matching_consent_required")
        profile.matching_consent_at = datetime.now(UTC)
    if interests is not None:
        profile.interests = [i.strip()[:60] for i in interests if i.strip()]
    if context is not None:
        profile.match_context = context
    if languages:
        user = db.get(User, current_user.id)
        onboarding.answer(
            profile, user, "languages", languages, skipped=False, source="matching_b3"
        )
    db.flush()


def set_matchable(
    db: Session,
    current_user: CurrentUser,
    occurrence_id: uuid.UUID,
    opt_in: bool,
    *,
    interests: list[str] | None = None,
    languages: list[str] | None = None,
    context: str | None = None,
    consent: bool = False,
) -> EventParticipant:
    """A registered attendee (free or paid) chooses whether to appear in this event's match list.
    A per-event preference, settable any time before or after check-in (ADR-024)."""
    me = db.execute(
        select(EventParticipant).where(
            EventParticipant.occurrence_id == occurrence_id,
            EventParticipant.user_id == current_user.id,
            EventParticipant.status == "registered",
        )
    ).scalar_one_or_none()
    if me is None:
        raise problem("not_a_participant", "You are not registered for this occurrence.")
    turned_on = opt_in and not me.is_matchable
    if opt_in:
        _apply_matching_form(
            db,
            current_user,
            interests=interests,
            languages=languages,
            context=context,
            consent=consent,
        )
    me.is_matchable = opt_in
    db.flush()
    if turned_on:
        from app.core.analytics import track
        from app.services.capacity import seats_taken

        track(
            "matching_enabled",
            {
                "user_id": str(current_user.id),
                "occurrence_id": str(occurrence_id),
                "participants": seats_taken(db, occurrence_id),
            },
        )
    logger.info(
        "matchable_set",
        extra={"extra_fields": {"occurrence_id": str(occurrence_id), "is_matchable": opt_in}},
    )
    return me


def _caller_participant(
    db: Session, current_user: CurrentUser, occurrence_id: uuid.UUID
) -> EventParticipant:
    me = db.execute(
        select(EventParticipant).where(
            EventParticipant.occurrence_id == occurrence_id,
            EventParticipant.user_id == current_user.id,
            # Participants exist from registration/purchase; matching is post-event (ADR-024).
            EventParticipant.attendance_status == "attended",
        )
    ).scalar_one_or_none()
    if me is None or not me.is_matchable:
        raise problem("not_a_participant")
    return me


def _others_of(db: Session, me: EventParticipant) -> list[EventParticipant]:
    """Other matchable, attended participants of `me`'s occurrence (excluding `me` and blocked)."""
    from app.services.moderation import blocked_user_ids

    others = list(
        db.execute(
            select(EventParticipant)
            .where(
                EventParticipant.occurrence_id == me.occurrence_id,
                EventParticipant.is_matchable.is_(True),
                EventParticipant.attendance_status == "attended",
                EventParticipant.id != me.id,
                # Matching is for accounts only (ADR-096): a guest shows up once activated.
                EventParticipant.user_id.is_not(None),
            )
            .order_by(EventParticipant.created_at)
        ).scalars()
    )
    if me.user_id is not None:
        blocked = blocked_user_ids(db, me.user_id)
        others = [p for p in others if p.user_id not in blocked]
    return others


def my_intents(db: Session, me: EventParticipant) -> dict[uuid.UUID, str]:
    """The type `me` already expressed toward each target of this occurrence.

    Returned with the match list so the UI can show the choice back and let the attendee change
    it: an intent is a standing statement, not a one-shot action, and it outlives the component
    that recorded it.
    """
    rows = db.execute(
        select(MatchIntent.to_participant_id, MatchIntent.relationship_type).where(
            MatchIntent.occurrence_id == me.occurrence_id,
            MatchIntent.from_participant_id == me.id,
        )
    ).all()
    return {row.to_participant_id: row.relationship_type for row in rows}


def my_matched_participant_ids(db: Session, me: EventParticipant) -> set[uuid.UUID]:
    """Participants `me` is already reciprocally matched with on this occurrence."""
    rows = db.execute(
        select(Match.participant_a_id, Match.participant_b_id).where(
            Match.occurrence_id == me.occurrence_id,
            Match.status == "matched",
            or_(Match.participant_a_id == me.id, Match.participant_b_id == me.id),
        )
    ).all()
    return {(b if a == me.id else a) for a, b in rows}


def matched_user_ids_elsewhere(db: Session, me: EventParticipant) -> set[uuid.UUID]:
    """User ids `me`'s account already matched with on a DIFFERENT occurrence.

    Matches are stored per-occurrence keyed by participant rows, and one account has a distinct
    participant row per occurrence — so "already matched with this person before" is a two-hop
    resolution: my user's participant rows → matches on other occurrences → the other side's
    participant rows → their user ids. Account-only: anonymous attendees have no stable identity
    across events (user_id NULL), so cross-event dedup isn't meaningful for them (ADR-024).
    """
    if me.user_id is None:
        return set()
    my_pids = set(
        db.execute(
            select(EventParticipant.id).where(EventParticipant.user_id == me.user_id)
        ).scalars()
    )
    matches = db.execute(
        select(Match).where(
            Match.status == "matched",
            Match.occurrence_id != me.occurrence_id,
            or_(
                Match.participant_a_id.in_(my_pids),
                Match.participant_b_id.in_(my_pids),
            ),
        )
    ).scalars()
    other_pids = {
        (m.participant_b_id if m.participant_a_id in my_pids else m.participant_a_id)
        for m in matches
    }
    if not other_pids:
        return set()
    rows = db.execute(
        select(EventParticipant.user_id).where(
            EventParticipant.id.in_(other_pids),
            EventParticipant.user_id.is_not(None),
        )
    ).scalars()
    return {uid for uid in rows if uid is not None}


def list_participants(
    db: Session, current_user: CurrentUser, occurrence_id: uuid.UUID
) -> tuple[EventParticipant, list[EventParticipant]]:
    """The caller's own participant row + the other matchable participants of the occurrence."""
    me = _caller_participant(db, current_user, occurrence_id)
    return me, _others_of(db, me)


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
    # No participant without an account (ADR-096): legacy tokens of guests no longer open.
    if me is None or not me.is_matchable or me.user_id is None:
        raise problem("invalid_match_token")
    return me


def _participant_email(db: Session, participant: EventParticipant) -> str | None:
    """The contact email for an anonymous participant — carried directly on the participant."""
    return participant.email


def avatar_of(db: Session, participant: EventParticipant) -> str | None:
    """The account participant's profile picture, shown in match/participant lists (ADR-024).
    Anonymous attendees have no avatar."""
    if participant.user_id is None:
        return None
    user = db.get(User, participant.user_id)
    return user.avatar_url if user else None


_CONTACT_LABELS = {
    "phone": "Téléphone",
    "whatsapp": "WhatsApp",
    "telegram": "Telegram",
    "instagram": "Instagram",
    "email": "Email",
}


def contact_of(db: Session, participant: EventParticipant) -> dict:
    """Contact channels a match may see (ADR-024). An account reveals its profile handles unless
    `social_visibility='never'`; an anonymous attendee reveals only the email it gave at signup.
    Reflects the *owner's* choice, not the viewer's. Empty channels are omitted."""
    if participant.user_id is None:
        return {"email": participant.email} if participant.email else {}
    user = db.get(User, participant.user_id)
    if user is None:
        return {}
    profile = db.get(UserProfile, user.id)
    if profile is not None and profile.social_visibility == "never":
        return {}
    channels = {
        "email": user.email,
        "phone": user.phone,
        "whatsapp": user.whatsapp,
        "telegram": user.telegram,
        "instagram": user.instagram,
    }
    # The member picks which channels their connections see (ADR-090).
    shared = set(
        profile.shared_contact_channels if profile is not None else DEFAULT_SHARED_CHANNELS
    )
    return {k: v for k, v in channels.items() if v and k in shared}


def _contact_lines(contact: dict) -> list[str]:
    return [f"{_CONTACT_LABELS.get(k, k)} : {v}" for k, v in contact.items()]


_PROMPT_TITLE = {
    "fr": "Les rencontres sont ouvertes",
    "en": "Matching is open",
    "es": "Las conexiones están abiertas",
}
_PROMPT_BODY = {
    "fr": "L'événement est terminé, mais les rencontres ne font que commencer ! Découvrez les "
    "autres participant·e·s présent·e·s, indiquez avec qui vous aimeriez rester en contact "
    "(ami, pro ou plus), et si l'intérêt est réciproque, nous vous mettons en relation.",
    "en": "The event is over, but the connections are just beginning! See the other attendees, "
    "tell us who you'd like to stay in touch with (friend, pro or more), and if the interest is "
    "mutual, we'll put you in touch.",
    "es": "El evento ha terminado, ¡pero las conexiones no han hecho más que empezar! Descubre a "
    "los demás asistentes, indícanos con quién te gustaría seguir en contacto (amistad, "
    "profesional o algo más) y, si el interés es mutuo, os ponemos en contacto.",
}


def _prompt_account(db: Session, participant: EventParticipant) -> bool:
    """Send the 'you can match' prompt to an account participant via the notification layer."""
    from app.services.notifications import create_notification, dispatch

    user = db.get(User, participant.user_id)
    if user is None:
        return False
    locale = user.locale if user.locale in _PROMPT_TITLE else "fr"
    # Deep-link to the occurrence's matching page (lists the other matchable attendees + lets the
    # member declare typed intents), not the generic app home (ADR-024/050).
    url = f"{get_settings().app_url}/app/match/{participant.occurrence_id}"
    notif = create_notification(
        db,
        user.id,
        type="match_prompt",
        channel="email",
        title=_PROMPT_TITLE[locale],
        body=_PROMPT_BODY[locale],
        # match_url drives the CTA button (the body no longer carries a raw URL).
        payload={"occurrence_id": str(participant.occurrence_id), "match_url": url},
    )
    dispatch(db, notif, user)
    return True


def _prompt_anonymous(db: Session, participant: EventParticipant) -> bool:
    """B-6 for a guest (ADR-096): matching is reserved to accounts, so the J+1 prompt invites the
    guest to activate their space (1 click, email prefilled); the admission follows the account
    and the matches open there. No match-only magic link any more."""
    from urllib.parse import urlencode

    from app.providers.notifications import get_notification_provider
    from app.services.email_render import render_email

    email = _participant_email(db, participant)
    if not email:
        return False
    locale = participant.locale if participant.locale in _PROMPT_TITLE else "fr"
    qs = urlencode({"email": email, "lang": locale, "step": "B-6"})
    url = f"{get_settings().app_url}/activate?{qs}"
    title = _ANON_TITLE[locale]
    body = _ANON_BODY[locale]
    html = render_email("match_prompt", locale, {"title": title, "body": body, "match_url": url})
    get_notification_provider().send(channel="email", to=email, title=title, body=body, html=html)
    return True


_ANON_TITLE = {
    "fr": "Vos mises en relation vous attendent",
    "en": "Your connections are waiting",
    "es": "Tus contactos te esperan",
}
_ANON_BODY = {
    "fr": "Activez votre espace New Here en 1 clic pour voir qui vous avez rencontré.",
    "en": "Activate your New Here space in 1 click to see who you met.",
    "es": "Activa tu espacio New Here en 1 clic para ver a quién has conocido.",
}


def send_match_prompts(db: Session, occurrence_id: uuid.UUID) -> int:
    """Send the post-event "you can match" prompt to every matchable participant of the occurrence
    not yet prompted — accounts via the notification layer, anonymous via a magic-link email
    (ADR-050). Idempotent: `prompted_at` is stamped, so re-runs send nothing. Returns the count."""
    participants = db.execute(
        select(EventParticipant).where(
            EventParticipant.occurrence_id == occurrence_id,
            EventParticipant.is_matchable.is_(True),
            EventParticipant.attendance_status == "attended",
            EventParticipant.prompted_at.is_(None),
        )
    ).scalars()

    sent = 0
    for p in participants:
        ok = _prompt_account(db, p) if p.user_id is not None else _prompt_anonymous(db, p)
        if ok:
            p.prompted_at = datetime.now(UTC)
            db.flush()
            sent += 1

    logger.info(
        "match_prompts_sent",
        extra={"extra_fields": {"occurrence_id": str(occurrence_id), "count": sent}},
    )
    return sent


def due_occurrences_for_prompt(db: Session) -> list[uuid.UUID]:
    """Occurrences that ended at least `match_prompt_delay_hours` ago (within a recent window) and
    still have matchable participants not yet prompted (ADR-050). Drives the auto sweep."""
    from app.models.event import EventOccurrence

    settings = get_settings()
    now = datetime.now(UTC)
    cutoff = now - timedelta(hours=settings.match_prompt_delay_hours)
    window_start = now - timedelta(days=settings.match_prompt_window_days)
    effective_end = func.coalesce(EventOccurrence.end_at, EventOccurrence.start_at)
    rows = db.execute(
        select(EventParticipant.occurrence_id)
        .join(EventOccurrence, EventOccurrence.id == EventParticipant.occurrence_id)
        .where(
            EventParticipant.is_matchable.is_(True),
            EventParticipant.attendance_status == "attended",
            EventParticipant.prompted_at.is_(None),
            effective_end <= cutoff,
            effective_end >= window_start,
        )
        .distinct()
    ).scalars()
    return list(rows)


def run_match_prompt_sweep(db: Session) -> dict:
    """Auto trigger (ADR-050): prompt every occurrence due for it. Idempotent via `prompted_at`."""
    occ_ids = due_occurrences_for_prompt(db)
    sent = sum(send_match_prompts(db, oid) for oid in occ_ids)
    logger.info(
        "match_prompt_sweep",
        extra={"extra_fields": {"occurrences": len(occ_ids), "sent": sent}},
    )
    return {"occurrences": len(occ_ids), "sent": sent}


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
            EventParticipant.attendance_status == "attended",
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


def displayed_match_type(type_a: str, type_b: str) -> str:
    """The relationship type shown for a match (ADR-024). Neither side's actual choice is revealed:
    a mismatch shows as a plain "friend" connection, and only a perfect agreement (both romantic,
    both pro, both friend) surfaces that shared type. Used everywhere a match is displayed — the
    member's connections, and the admin matching/activity views — so all surfaces agree."""
    return type_a if type_a == type_b else "friend"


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

    # A blocked person disappears from the blocker's own list too — blocking someone and still
    # seeing them, with their phone number, is the opposite of what the action promises
    # (client feedback 2026-08-17, ADR-079).
    from app.services.moderation import blocked_user_ids

    blocked = blocked_user_ids(db, current_user.id)

    out: list[dict] = []
    for match, start_at, event_title in rows:
        i_am_a = match.participant_a_id in my_pids
        other_id = match.participant_b_id if i_am_a else match.participant_a_id
        my_type = match.type_a if i_am_a else match.type_b
        their_type = match.type_b if i_am_a else match.type_a
        other = db.get(EventParticipant, other_id)
        if other is not None and other.user_id in blocked:
            continue
        out.append(
            {
                "match_id": match.id,
                "user_id": other.user_id if other else None,
                "display_name": other.display_name if other else "Participant",
                "avatar_url": avatar_of(db, other) if other else None,
                "event_title": event_title,
                "start_at": start_at,
                "display_type": displayed_match_type(my_type, their_type),
                # A match reveals the other person's contact channels (ADR-024).
                "contact": contact_of(db, other) if other else {},
            }
        )
    return out


def _notify_match(
    db: Session,
    participant: EventParticipant,
    other: EventParticipant,
    match_type: str = "friend",
) -> None:
    """Notify a participant of a new match and reveal the other's contact (ADR-024). Accounts go
    through the notification layer; anonymous holders get a direct FR email (ADR-050)."""
    other_name = other.display_name
    contact_lines = _contact_lines(contact_of(db, other))
    if participant.user_id is None:
        _notify_match_anonymous(db, participant, other_name, contact_lines, match_type)
        return
    user = db.get(User, participant.user_id)
    if user is None:
        return
    from app.services.notifications import create_notification, dispatch

    locale = user.locale if user.locale in _MATCH_TITLE else "fr"
    body = _MATCH_BODY[locale].format(name=other_name, type=_match_type_label(match_type, locale))
    if contact_lines:
        body += "\n\nCoordonnées : " + " · ".join(contact_lines)
    notif = create_notification(
        db,
        user.id,
        type="match",
        channel="email",
        title=_MATCH_TITLE[locale],
        body=body,
        payload={"match_with": other_name, "contact": contact_of(db, other)},
    )
    dispatch(db, notif, user)


def _notify_match_anonymous(
    db: Session,
    participant: EventParticipant,
    other_name: str,
    contact_lines: list[str],
    match_type: str = "friend",
) -> None:
    """Email an anonymous matched participant (email-only, FR at MVP — ADR-050). Reveals the other's
    contact + includes their active match-link. No `notifications` row (it's user-keyed)."""
    from app.providers.notifications import get_notification_provider
    from app.services.email_render import render_email

    email = _participant_email(db, participant)
    if not email:
        return
    body = _MATCH_BODY["fr"].format(name=other_name, type=_match_type_label(match_type, "fr"))
    context: dict = {"title": _MATCH_TITLE["fr"], "body": body, "contact_lines": contact_lines}
    token = db.execute(
        select(MatchAccessToken.token)
        .where(
            MatchAccessToken.event_participant_id == participant.id,
            MatchAccessToken.expires_at > datetime.now(UTC),
        )
        .order_by(MatchAccessToken.created_at.desc())
    ).scalar_one_or_none()
    if token is not None:
        context["match_url"] = match_access_url(token)
    html = render_email("match", "fr", context)
    get_notification_provider().send(
        channel="email", to=email, title=_MATCH_TITLE["fr"], body=body, html=html
    )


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
        or target.attendance_status != "attended"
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
        # Idempotent re-intent — but it may carry a *new* type, and the match keeps its own
        # snapshot of both sides' types. Without this the two tables drift apart for good:
        # `match_intents` says friend, `matches` still says romantic. No re-notification: the
        # pair already knows they matched.
        match.type_a, match.type_b = type_a, type_b
        db.flush()
        return True, match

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
    shown = displayed_match_type(type_a, type_b)
    _notify_match(db, a, b, shown)
    _notify_match(db, b, a, shown)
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
