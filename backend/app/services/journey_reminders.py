"""Arrival-journey reminders (ADR-094) — the spec's M2, M3, M5, M6, plus the waitlist alert.

One sweep, pinged hourly in the daytime. Each run collects every due message, then sends **at most
one per recipient per 24 hours, the one closest to its event first** (waitlist > M5 J-1 > M6 J-3 >
onboarding M3 > M2). Every message is recorded in `journey_messages`, so it is never sent twice, and
each stops as soon as its action is done (onboarding completed, account activated, matching on).

- M2 / M3: A1 onboarding not completed, J+1 / J+4 after sign-up (porte A members only: an account
  activated from a guest purchase answers Q1+Q5 and gets the rest later). Service messages.
- M5: guest admission (no account) to an occurrence starting within 36 h → « Activer mon espace ».
  Service message.
- M6: occurrence starting within 3 days with ≥ 6 participants, participant without matching →
  « Activer le matching ». Members: through the notification layer (opt-ins respected).
- WAITLIST: a seat freed on an occurrence someone waited for → « Une place s'est libérée ».
- M7 is the post-event match prompt (ADR-050, `send_match_prompts`), already hourly.

M1 is GoTrue's sign-in email (ADR-092); M4 the ticket confirmation (ADR-093).
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from urllib.parse import urlencode

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.analytics import track
from app.core.config import get_settings
from app.core.logging import get_logger
from app.models.event import Event, EventOccurrence
from app.models.journey import JourneyMessage
from app.models.participant import EventParticipant, EventWaitlistEntry
from app.models.user import User, UserProfile
from app.providers.notifications import get_notification_provider
from app.services import onboarding
from app.services.capacity import seats_remaining, seats_taken
from app.services.email_render import render_email

logger = get_logger("app.journey_reminders")

M6_MIN_PARTICIPANTS = 6
# Lower = sent first when one recipient has several due messages the same day.
_PRIORITY = {"WAITLIST": 0, "M5": 1, "M6": 2, "M3": 3, "M2": 4}

_COPY: dict[str, dict[str, tuple[str, str, str]]] = {
    # code -> locale -> (title, body, CTA label). {n}, {title}, {x} are filled per message.
    "M2": {
        "fr": (
            "Plus que {n} questions pour votre plan d'installation",
            "Vous y êtes presque : répondez aux dernières questions et recevez votre plan "
            "d'installation personnalisé.",
            "Reprendre le questionnaire",
        ),
        "en": (
            "Only {n} questions left for your settling-in plan",
            "Almost there: answer the last questions and get your personalised settling-in plan.",
            "Resume the questionnaire",
        ),
        "es": (
            "Solo quedan {n} preguntas para tu plan de instalación",
            "Ya casi está: responde a las últimas preguntas y recibe tu plan de instalación "
            "personalizado.",
            "Retomar el cuestionario",
        ),
    },
    "M3": {
        "fr": (
            "Votre plan d'installation vous attend",
            "Quelques réponses suffisent pour des recommandations adaptées à votre arrivée.",
            "Reprendre le questionnaire",
        ),
        "en": (
            "Your settling-in plan is waiting",
            "A few answers are enough for recommendations that fit your arrival.",
            "Resume the questionnaire",
        ),
        "es": (
            "Tu plan de instalación te espera",
            "Bastan unas respuestas para recibir recomendaciones adaptadas a tu llegada.",
            "Retomar el cuestionario",
        ),
    },
    "M5": {
        "fr": (
            "C'est demain : retrouvez votre billet",
            "« {title} », c'est demain. Activez votre espace pour garder votre billet sous la "
            "main et voir qui participe.",
            "Activer mon espace",
        ),
        "en": (
            "It's tomorrow: find your ticket",
            "“{title}” is tomorrow. Activate your space to keep your ticket at hand and see who "
            "is coming.",
            "Activate my space",
        ),
        "es": (
            "Es mañana: recupera tu entrada",
            "« {title} » es mañana. Activa tu espacio para tener tu entrada a mano y ver quién "
            "participa.",
            "Activar mi espacio",
        ),
    },
    "M6": {
        "fr": (
            "{x} personnes participent à {title}",
            "{x} personnes participent. Activez le matching pour savoir qui rencontrer.",
            "Activer le matching",
        ),
        "en": (
            "{x} people are going to {title}",
            "{x} people are going. Turn on matching to know who to meet.",
            "Turn on matching",
        ),
        "es": (
            "{x} personas participan en {title}",
            "Participan {x} personas. Activa el matching para saber a quién conocer.",
            "Activar el matching",
        ),
    },
    "WAITLIST": {
        "fr": (
            "Une place s'est libérée pour {title}",
            "Bonne nouvelle : une place s'est libérée. Premier arrivé, premier servi.",
            "Réserver ma place",
        ),
        "en": (
            "A seat freed up for {title}",
            "Good news: a seat is available again. First come, first served.",
            "Book my seat",
        ),
        "es": (
            "Se ha liberado una plaza para {title}",
            "Buenas noticias: vuelve a haber una plaza. Por orden de llegada.",
            "Reservar mi plaza",
        ),
    },
}


_UNSUB_LABEL = {
    "fr": "Ne plus recevoir ces invitations",
    "en": "Stop these invitations",
    "es": "No recibir más estas invitaciones",
}


@dataclass
class _Due:
    code: str
    recipient: str
    locale: str
    cta_url: str
    fmt: dict
    user: User | None = None
    occurrence_id: uuid.UUID | None = None
    service: bool = True  # service message (M2–M5, waitlist): sent regardless of opt-ins
    starts_in: timedelta = timedelta.max
    waitlist_entry: EventWaitlistEntry | None = None


def _norm(email: str) -> str:
    return email.strip().lower()


# ---- M6 unsubscribe (ADR-096) ----------------------------------------------------------------
# M6 is not a service message: every copy carries a one-click link. The opt-out is kept as a
# `journey_messages` row (code M6_OPTOUT, no occurrence) — no account needed, guests included.
M6_OPTOUT = "M6_OPTOUT"


def unsubscribe_token(email: str) -> str:
    import hashlib
    import hmac

    key = get_settings().jwt_secret.encode()
    return hmac.new(key, f"unsub:M6:{_norm(email)}".encode(), hashlib.sha256).hexdigest()[:32]


def unsubscribe_url(email: str, locale: str) -> str:
    qs = urlencode({"email": _norm(email), "t": unsubscribe_token(email), "lang": locale})
    return f"{get_settings().app_url}/unsubscribe?{qs}"


def unsubscribe_m6(db: Session, email: str, token: str) -> None:
    import hmac

    from app.core.errors import problem

    if not hmac.compare_digest(unsubscribe_token(email), token):
        raise problem("invalid_unsubscribe_link")
    target = _norm(email)
    if not _already(db, M6_OPTOUT, target, None):
        db.add(JourneyMessage(code=M6_OPTOUT, recipient=target, sent_at=datetime.now(UTC)))
        db.flush()
        track("journey_unsubscribed", {"code": "M6"})


def _loc(locale: str | None) -> str:
    return locale if locale in ("fr", "en", "es") else "fr"


def _already(db: Session, code: str, recipient: str, occurrence_id: uuid.UUID | None) -> bool:
    q = select(JourneyMessage.id).where(
        JourneyMessage.code == code, JourneyMessage.recipient == recipient
    )
    q = q.where(
        JourneyMessage.occurrence_id.is_(None)
        if occurrence_id is None
        else JourneyMessage.occurrence_id == occurrence_id
    )
    return db.execute(q.limit(1)).first() is not None


def _account(db: Session, email: str) -> User | None:
    return db.execute(
        select(User).where(func.lower(User.email) == _norm(email), User.status == "active")
    ).scalar_one_or_none()


# ---- collectors ---------------------------------------------------------------------------


def _onboarding_due(db: Session, now: datetime) -> list[_Due]:
    """M2 (J+1) / M3 (J+4): a one-day window each, so accounts older than the feature are never
    swept up at deploy time."""
    app_url = get_settings().app_url
    out: list[_Due] = []
    for code, days in (("M2", 1), ("M3", 4)):
        rows = db.execute(
            select(User, UserProfile)
            .join(UserProfile, UserProfile.user_id == User.id)
            .where(
                User.status == "active",
                User.created_at <= now - timedelta(days=days),
                User.created_at > now - timedelta(days=days + 1),
                UserProfile.onboarding_completed_at.is_(None),
            )
        ).all()
        for user, profile in rows:
            if "activation_b1" in (profile.answer_sources or {}).values():
                continue  # porte B member: the rest of A1 comes with B3, not as a reminder
            st = onboarding.state(profile)
            if st["completed"] or not user.email:
                continue
            out.append(
                _Due(
                    code=code,
                    recipient=_norm(user.email),
                    locale=_loc(user.locale),
                    cta_url=f"{app_url}/app/onboarding",
                    fmt={"n": st["remaining"]},
                    user=user,
                )
            )
    return out


def _upcoming(db: Session, now: datetime, within: timedelta):
    return db.execute(
        select(EventOccurrence, Event)
        .join(Event, Event.id == EventOccurrence.event_id)
        .where(
            EventOccurrence.status == "scheduled",
            EventOccurrence.start_at > now,
            EventOccurrence.start_at <= now + within,
            Event.status == "published",
        )
    ).all()


def _guest_activation_due(db: Session, now: datetime) -> list[_Due]:
    """M5: guest admission (still no account) to an occurrence starting within 36 hours."""
    app_url = get_settings().app_url
    out: list[_Due] = []
    for occ, event in _upcoming(db, now, timedelta(hours=36)):
        guests = db.execute(
            select(EventParticipant).where(
                EventParticipant.occurrence_id == occ.id,
                EventParticipant.status == "registered",
                EventParticipant.user_id.is_(None),
                EventParticipant.email.is_not(None),
            )
        ).scalars()
        for p in guests:
            email = _norm(p.email or "")
            if _account(db, email) is not None:
                continue  # activated meanwhile (purchase attached at sign-up)
            qs = urlencode({"email": email, "lang": _loc(p.locale), "step": "M5"})
            out.append(
                _Due(
                    code="M5",
                    recipient=email,
                    locale=_loc(p.locale),
                    cta_url=f"{app_url}/activate?{qs}",
                    fmt={"title": event.title},
                    occurrence_id=occ.id,
                    starts_in=occ.start_at - now,
                )
            )
    return out


def _matching_due(db: Session, now: datetime) -> list[_Due]:
    """M6: J-3, from 6 participants, to whoever has not turned matching on."""
    app_url = get_settings().app_url
    out: list[_Due] = []
    for occ, event in _upcoming(db, now, timedelta(days=3)):
        count = seats_taken(db, occ.id)
        if count < M6_MIN_PARTICIPANTS:
            continue
        rows = db.execute(
            select(EventParticipant).where(
                EventParticipant.occurrence_id == occ.id,
                EventParticipant.status == "registered",
                EventParticipant.is_matchable.is_(False),
            )
        ).scalars()
        for p in rows:
            user = db.get(User, p.user_id) if p.user_id else None
            email = _norm(user.email if user else (p.email or ""))
            if not email:
                continue
            if _already(db, M6_OPTOUT, email, None):
                continue
            locale = _loc(user.locale if user else p.locale)
            if user is not None:
                url = f"{app_url}/app/events/{event.slug}"
            else:
                # « Non activé : crée le compte si besoin » — activation first, then matching.
                qs = urlencode({"email": email, "lang": locale, "step": "B-5"})
                url = f"{app_url}/activate?{qs}"
            out.append(
                _Due(
                    code="M6",
                    recipient=email,
                    locale=locale,
                    cta_url=url,
                    fmt={"title": event.title, "x": count},
                    user=user,
                    occurrence_id=occ.id,
                    service=False,
                    starts_in=occ.start_at - now,
                )
            )
    return out


def _waitlist_due(db: Session, now: datetime) -> list[_Due]:
    """A seat freed up: alert as many waiting emails as there are free seats, oldest first."""
    app_url = get_settings().app_url
    out: list[_Due] = []
    occ_ids = db.execute(
        select(EventWaitlistEntry.occurrence_id)
        .where(EventWaitlistEntry.notified_at.is_(None))
        .distinct()
    ).scalars()
    for occ_id in list(occ_ids):
        occ = db.get(EventOccurrence, occ_id)
        event = db.get(Event, occ.event_id) if occ else None
        if occ is None or event is None or occ.status != "scheduled" or occ.start_at <= now:
            continue
        free = seats_remaining(db, occ)
        if not free:  # None = unlimited capacity cannot have a waitlist; 0 = still full
            continue
        entries = db.execute(
            select(EventWaitlistEntry)
            .where(
                EventWaitlistEntry.occurrence_id == occ_id,
                EventWaitlistEntry.notified_at.is_(None),
            )
            .order_by(EventWaitlistEntry.created_at)
            .limit(free)
        ).scalars()
        for e in entries:
            out.append(
                _Due(
                    code="WAITLIST",
                    recipient=_norm(e.email),
                    locale=_loc(e.locale),
                    cta_url=f"{app_url}/public/events/{event.slug}",
                    fmt={"title": event.title},
                    occurrence_id=occ_id,
                    starts_in=occ.start_at - now,
                    waitlist_entry=e,
                )
            )
    return out


# ---- sending ------------------------------------------------------------------------------


def _send(db: Session, due: _Due) -> bool:
    title_t, body_t, cta = _COPY[due.code][due.locale]
    title = title_t.format(**due.fmt)
    body = body_t.format(**due.fmt)
    unsub = unsubscribe_url(due.recipient, due.locale) if due.code == "M6" else None
    context = {
        "title": title,
        "body": body,
        "cta_url": due.cta_url,
        "cta_label": cta,
        "unsubscribe_url": unsub,
        "unsubscribe_label": _UNSUB_LABEL[due.locale],
    }
    if due.user is not None and not due.service:
        # Members' non-service messages go through the notification layer: opt-ins respected.
        from app.services.notifications import create_notification, dispatch

        notif = create_notification(
            db,
            due.user.id,
            type="journey_reminder",
            channel="email",
            title=title,
            body=body,
            payload={
                "cta_url": due.cta_url,
                "cta_label": cta,
                "code": due.code,
                "unsubscribe_url": unsub,
                "unsubscribe_label": _UNSUB_LABEL[due.locale],
            },
        )
        return dispatch(db, notif, due.user) is not None
    html = render_email("journey_reminder", due.locale, context)
    get_notification_provider().send(
        channel="email", to=due.recipient, title=title, body=body, html=html
    )
    return True


def run_journey_reminders(db: Session, now: datetime | None = None) -> dict[str, int]:
    now = now or datetime.now(UTC)
    candidates = [
        *_waitlist_due(db, now),
        *_guest_activation_due(db, now),
        *_matching_due(db, now),
        *_onboarding_due(db, now),
    ]
    candidates = [c for c in candidates if not _already(db, c.code, c.recipient, c.occurrence_id)]
    candidates.sort(key=lambda c: (_PRIORITY[c.code], c.starts_in))

    # One message per recipient per 24 h: whoever got one recently waits for the next run.
    recent = set(
        db.execute(
            select(JourneyMessage.recipient).where(
                JourneyMessage.sent_at > now - timedelta(hours=24)
            )
        ).scalars()
    )
    sent: dict[str, int] = {}
    for c in candidates:
        if c.recipient in recent:
            continue
        recent.add(c.recipient)
        delivered = _send(db, c)
        if c.waitlist_entry is not None:
            c.waitlist_entry.notified_at = now
        # Recorded even when an opt-out skipped it: the reminder is « done », never retried.
        db.add(
            JourneyMessage(
                code=c.code,
                recipient=c.recipient,
                user_id=c.user.id if c.user else None,
                occurrence_id=c.occurrence_id,
                sent_at=now,
            )
        )
        db.flush()
        if delivered:
            sent[c.code] = sent.get(c.code, 0) + 1
            track("journey_message_sent", {"code": c.code})
    logger.info("journey_reminders", extra={"extra_fields": sent})
    return sent
