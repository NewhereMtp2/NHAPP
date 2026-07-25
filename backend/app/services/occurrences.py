"""Recurrence presets and bounded occurrence generation (ADR-031).

A non-recurring event yields exactly one occurrence. weekly/monthly events generate
occurrences from `start_at` up to min(recurrence_until, horizon). The extension job
(stub) re-runs this as the horizon rolls forward.
"""

from __future__ import annotations

import secrets
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.authz import assert_same_city
from app.core.config import get_settings
from app.core.errors import problem
from app.core.logging import get_logger
from app.models.event import Event, EventOccurrence
from app.models.participant import EventParticipant
from app.models.payment import EventOrder
from app.models.user import User
from app.services.audit import record_audit

logger = get_logger("app.occurrences")

RECURRENCE_TYPES = ("none", "weekly", "monthly")

_CANCEL_TITLE = {
    "fr": "Événement annulé",
    "en": "Event cancelled",
    "es": "Evento cancelado",
}
_CANCEL_BODY = {
    "fr": "Nous sommes désolés de vous prévenir que « {title} », prévu le {date}, a été annulé. "
    "Si vous aviez payé une place, vous serez intégralement remboursé·e sous quelques jours, sans "
    "démarche de votre part. Découvrez d'autres événements près de chez vous pour ne rien manquer.",
    "en": "We're sorry to let you know that “{title}”, scheduled for {date}, has been cancelled. "
    "If you paid for a spot, you'll be fully refunded within a few days, with nothing to do on "
    "your side. Browse other events near you so you don't miss out.",
    "es": "Lamentamos informarte de que «{title}», previsto el {date}, ha sido cancelado. Si "
    "habías pagado una plaza, se te reembolsará por completo en unos días, sin que tengas que "
    "hacer nada. Descubre otros eventos cerca de ti para no perderte nada.",
}


def _add_months(dt: datetime, months: int) -> datetime:
    month_index = dt.month - 1 + months
    year = dt.year + month_index // 12
    month = month_index % 12 + 1
    # Clamp day to the last valid day of the target month.
    for day in (dt.day, 28, 29, 30, 31):
        try:
            return dt.replace(year=year, month=month, day=min(day, dt.day))
        except ValueError:
            continue
    return dt.replace(year=year, month=month, day=28)


def generate_occurrence_starts(
    start_at: datetime,
    recurrence_type: str,
    recurrence_until: datetime | None = None,
    *,
    now: datetime | None = None,
    horizon_days: int | None = None,
) -> list[datetime]:
    """Return the list of occurrence start datetimes for an event definition."""
    if recurrence_type not in RECURRENCE_TYPES:
        raise ValueError(f"Unknown recurrence_type: {recurrence_type}")
    if recurrence_type == "none":
        return [start_at]

    now = now or datetime.now(UTC)
    horizon_days = horizon_days or get_settings().occurrence_horizon_days
    horizon_end = now + timedelta(days=horizon_days)
    end = min(recurrence_until, horizon_end) if recurrence_until else horizon_end

    starts: list[datetime] = []
    current = start_at
    # Safety bound to avoid runaway loops on bad input.
    for _ in range(366):
        if current > end:
            break
        starts.append(current)
        if recurrence_type == "weekly":
            current = current + timedelta(weeks=1)
        else:  # monthly
            current = _add_months(current, 1)
    return starts or [start_at]


def new_checkin_code() -> str:
    """Opaque per-occurrence code encoded in the check-in QR (ADR-023)."""
    return secrets.token_urlsafe(9)


def extend_recurring_horizon(db: Session) -> dict[str, int]:
    """Roll the bounded occurrence horizon forward (ADR-031). For every recurring event, regenerate
    occurrence starts up to the current horizon and insert the ones that don't exist yet — so a
    long-running weekly event keeps having future dates. Idempotent: existing starts are skipped.
    Pinged by a deploy-time cron (no in-process scheduler)."""
    created = 0
    events = list(db.execute(select(Event).where(Event.recurrence_type != "none")).scalars())
    for event in events:
        occ_rows = list(
            db.execute(
                select(EventOccurrence).where(EventOccurrence.event_id == event.id)
            ).scalars()
        )
        if not occ_rows:
            continue
        anchor = min(occ_rows, key=lambda o: o.start_at)
        duration = anchor.end_at - anchor.start_at if anchor.end_at is not None else None
        existing_starts = {o.start_at for o in occ_rows}
        for start in generate_occurrence_starts(
            anchor.start_at, event.recurrence_type, event.recurrence_until
        ):
            if start in existing_starts:
                continue
            db.add(
                EventOccurrence(
                    event_id=event.id,
                    start_at=start,
                    end_at=start + duration if duration is not None else None,
                    capacity=anchor.capacity,
                    checkin_code=new_checkin_code(),
                    status="scheduled",
                )
            )
            created += 1
    db.flush()
    logger.info("occurrence_horizon_extended", extra={"extra_fields": {"created": created}})
    return {"created": created}


def _cancel_and_refund_occurrence(
    db: Session, event: Event, occ: EventOccurrence
) -> tuple[list[dict[str, Any]], int]:
    """Cancel one scheduled occurrence: mark it cancelled, free capacity, build its refund list
    (paid orders → refunded) and notify registrants. Shared by occurrence-cancel and event-archive
    (ADR-031/073). Returns (refunds, notified_count). Assumes authorization already done."""
    occ.status = "cancelled"

    paid_orders = list(
        db.execute(
            select(EventOrder).where(
                EventOrder.occurrence_id == occ.id, EventOrder.status == "paid"
            )
        ).scalars()
    )
    refunds: list[dict[str, Any]] = []
    for order in paid_orders:
        refunds.append(
            {
                "order_id": str(order.id),
                "participant_id": str(order.participant_id) if order.participant_id else None,
                "user_id": str(order.user_id) if order.user_id else None,
                "email": order.email,
                "amount_cents": order.amount_cents,
            }
        )
        order.status = "refunded"

    participants = list(
        db.execute(
            select(EventParticipant).where(
                EventParticipant.occurrence_id == occ.id,
                EventParticipant.status == "registered",
            )
        ).scalars()
    )
    for participant in participants:
        participant.status = "cancelled"

    notified = _notify_cancellation(db, event, occ, participants)
    return refunds, notified


def cancel_occurrence(
    db: Session, current_user: CurrentUser, occurrence_id: uuid.UUID
) -> dict[str, Any]:
    """Admin-cancel one occurrence (ADR-031): mark cancelled, free capacity, build the refund
    list, log it to admin_audit_logs, and notify registrants. No real Stripe refund at MVP
    (the list is recorded for the operator to action)."""
    occ = db.get(EventOccurrence, occurrence_id)
    if occ is None:
        raise problem("occurrence_not_found")
    event = db.get(Event, occ.event_id)
    if event is None:
        raise problem("event_not_found")
    assert_same_city(current_user, event.city_id)
    if occ.status == "cancelled":
        raise problem("occurrence_cancelled")

    refunds, notified = _cancel_and_refund_occurrence(db, event, occ)

    record_audit(
        db,
        admin_user_id=current_user.id,
        action="cancel_occurrence",
        entity_type="event_occurrence",
        entity_id=occ.id,
        meta={"refunds": refunds, "notified": notified, "event_id": str(event.id)},
    )
    # Cancelling one date refunds exactly like archiving the event → same written recap, with a
    # Stripe link per attendee (ADR-076).
    if refunds:
        from app.services.notifications import notify_newhere_refunds_needed

        notify_newhere_refunds_needed(db, event=event, refunds=refunds)
    db.flush()
    logger.info(
        "occurrence_cancelled",
        extra={
            "extra_fields": {
                "occurrence_id": str(occ.id),
                "refunds": len(refunds),
                "notified": notified,
            }
        },
    )
    return {
        "occurrence_id": str(occ.id),
        "status": "cancelled",
        "refunds": refunds,
        "notified": notified,
    }


def _notify_cancellation(
    db: Session,
    event: Event,
    occ: EventOccurrence,
    participants: list[EventParticipant],
) -> int:
    """Notify affected attendees (one admission table — free + paid). Accounts via the
    notification layer (localized, opt-in respected); anonymous via a direct FR email."""
    from app.providers.notifications import get_notification_provider
    from app.services.email_render import render_email
    from app.services.notifications import create_notification, dispatch

    date = occ.start_at.date().isoformat()

    account_ids: set[uuid.UUID] = {p.user_id for p in participants if p.user_id is not None}
    notified = 0
    for user_id in account_ids:
        user = db.get(User, user_id)
        if user is None:
            continue
        locale = user.locale if user.locale in _CANCEL_TITLE else "fr"
        notif = create_notification(
            db,
            user.id,
            type="occurrence_cancelled",
            channel="email",
            title=_CANCEL_TITLE[locale],
            body=_CANCEL_BODY[locale].format(title=event.title, date=date),
            payload={"event_title": event.title, "date": date},
        )
        dispatch(db, notif, user)
        notified += 1

    # Anonymous recipients: participant emails (user_id null).
    anon_emails: set[str] = {p.email for p in participants if p.user_id is None and p.email}
    body = _CANCEL_BODY["fr"].format(title=event.title, date=date)
    for email in anon_emails:
        html = render_email(
            "occurrence_cancelled", "fr", {"title": _CANCEL_TITLE["fr"], "body": body}
        )
        get_notification_provider().send(
            channel="email", to=email, title=_CANCEL_TITLE["fr"], body=body, html=html
        )
        notified += 1

    return notified
