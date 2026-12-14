"""Event emails around a registration (ADR-101).

Three messages, one place:
- **Participant confirmation** — every admission (free or paid, member or guest) gets the full
  recap: QR code + unique entry code, exact date/time in the city's timezone, exact address with
  a map link, the event's important information and conditions, and how to reach the organiser.
- **Organiser alert** — each registration is emailed to whoever runs the event: the partner
  (its public contact email, else its team) or New Here for first-party events.
- **D-1 recap** — the list of registered people, sent to the organiser the day before
  (first hourly sweep once the occurrence starts within 24 h), deduplicated through
  `journey_messages` (code `ORG_RECAP`).

All sends are best-effort: an email failure never breaks a registration or a webhook.
"""

from __future__ import annotations

import secrets
import struct
import zlib
from datetime import UTC, datetime, timedelta
from urllib.parse import quote_plus
from zoneinfo import ZoneInfo

import qrcode
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.logging import get_logger
from app.models.city import City
from app.models.event import Event, EventOccurrence
from app.models.journey import JourneyMessage
from app.models.organization import OrganizationMember, Partner
from app.models.participant import EventParticipant
from app.models.user import User
from app.providers.notifications import get_notification_provider
from app.services.email_render import render_email

logger = get_logger("app.event_emails")

RECAP_CODE = "ORG_RECAP"
RECAP_LEAD = timedelta(hours=24)
_LOCALES = ("fr", "en", "es")


# ---- entry code + QR image -------------------------------------------------------------------


def ensure_entry_code(participant: EventParticipant) -> str:
    """Every admission carries a unique entry code (it used to be paid-only)."""
    if not participant.qr_code:
        participant.qr_code = f"tkt_{secrets.token_urlsafe(9)}"
    return participant.qr_code


def qr_png(data: str, scale: int = 8, border: int = 4) -> bytes:
    """A black-on-white PNG of `data`, written by hand (zlib + struct) so no imaging library is
    needed: e-mail clients block SVG and data: URIs, so the email links to this as a real PNG."""
    qr = qrcode.QRCode(border=border, error_correction=qrcode.constants.ERROR_CORRECT_M)
    qr.add_data(data)
    qr.make(fit=True)
    matrix = qr.get_matrix()
    size = len(matrix) * scale
    rows = bytearray()
    for row in matrix:
        line = bytes([0]) + b"".join((b"\x00" if dark else b"\xff") * scale for dark in row)
        rows += line * scale

    def chunk(kind: bytes, payload: bytes) -> bytes:
        return (
            struct.pack(">I", len(payload))
            + kind
            + payload
            + struct.pack(">I", zlib.crc32(kind + payload) & 0xFFFFFFFF)
        )

    header = struct.pack(">IIBBBBB", size, size, 8, 0, 0, 0, 0)  # 8-bit greyscale
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", header)
        + chunk(b"IDAT", zlib.compress(bytes(rows), 9))
        + chunk(b"IEND", b"")
    )


def qr_url(code: str) -> str:
    return f"{get_settings().api_public_url}/public/tickets/{quote_plus(code)}/qr.png"


# ---- shared context --------------------------------------------------------------------------


def _loc(locale: str | None) -> str:
    return locale if locale in _LOCALES else "fr"


def local_start(db: Session, occ: EventOccurrence, event: Event) -> datetime:
    city = db.get(City, event.city_id)
    tz = ZoneInfo(city.timezone) if city and city.timezone else UTC
    start = occ.start_at if occ.start_at.tzinfo else occ.start_at.replace(tzinfo=UTC)
    return start.astimezone(tz)


def format_when(db: Session, occ: EventOccurrence, event: Event) -> str:
    start = local_start(db, occ, event)
    text = start.strftime("%d/%m/%Y %H:%M")
    if occ.end_at:
        end = occ.end_at if occ.end_at.tzinfo else occ.end_at.replace(tzinfo=UTC)
        text += " – " + end.astimezone(start.tzinfo).strftime("%H:%M")
    return text


def organiser(db: Session, event: Event) -> dict:
    """Who runs the event and how to reach them: the partner's public contact (ADR-084), else
    New Here's own contact for first-party events."""
    settings = get_settings()
    partner = db.get(Partner, event.partner_id) if event.partner_id else None
    if partner is None:
        return {
            "name": "New Here",
            "email": settings.newhere_contact_email,
            "phone": None,
            "terms": None,
        }
    return {
        "name": partner.name,
        "email": partner.contact_email,
        "phone": partner.contact_phone,
        "terms": partner.terms,
    }


def organiser_recipients(db: Session, event: Event) -> list[str]:
    """Where organiser emails go: the partner's contact email, else every team member's account
    email; New Here's contact address for first-party events."""
    if event.partner_id is None:
        return [get_settings().newhere_contact_email]
    partner = db.get(Partner, event.partner_id)
    if partner is None:
        return []
    if partner.contact_email:
        return [partner.contact_email]
    return [
        e
        for e in db.execute(
            select(User.email)
            .join(OrganizationMember, OrganizationMember.user_id == User.id)
            .where(OrganizationMember.organization_id == partner.organization_id)
        ).scalars()
        if e
    ]


def registration_extras(
    db: Session, participant: EventParticipant, occ: EventOccurrence, event: Event
) -> dict:
    """What the participant confirmation adds on top of the ticket recap (ADR-101)."""
    from app.services.legal import documents_for

    code = ensure_entry_code(participant)
    org = organiser(db, event)
    where = ", ".join(p for p in (event.venue_name, event.address) if p) or None
    return {
        "qr_code": code,
        "qr_image_url": qr_url(code),
        "event_date": format_when(db, occ, event),
        "venue": where,
        "map_url": (
            f"https://www.google.com/maps/search/?api=1&query={quote_plus(event.address or where)}"
            if where
            else None
        ),
        "important_info": event.description,
        "conditions": org["terms"],
        "organiser_name": org["name"],
        "organiser_email": org["email"],
        "organiser_phone": org["phone"],
        # The partner's PDFs that apply (CGV, image rights…, ADR-103).
        "documents": [
            {"title": d.title, "url": d.url}
            for d in documents_for(db, event.partner_id, event_id=event.id)
        ],
    }


def confirm_registration(
    db: Session,
    participant: EventParticipant,
    occ: EventOccurrence,
    event: Event,
    *,
    amount_cents: int | None = None,
    currency: str | None = None,
    activation_url: str | None = None,
    holder_name: str | None = None,
    locale: str | None = None,
) -> None:
    """The participant's confirmation, then the organiser alert. Best-effort, never raises."""
    from app.services.notifications import _format_amount, notify_ticket_confirmation

    try:
        extras = registration_extras(db, participant, occ, event)
        notify_ticket_confirmation(
            db,
            user_id=participant.user_id,
            email=participant.email,
            event_title=event.title,
            event_date=extras["event_date"],
            amount_cents=amount_cents,
            currency=currency,
            qr_code=extras["qr_code"],
            holder_name=holder_name or participant.display_name,
            venue=extras["venue"],
            locale=_loc(locale or participant.locale),
            activation_url=activation_url,
            extra={k: v for k, v in extras.items() if k not in ("qr_code", "event_date", "venue")},
        )
    except Exception:  # noqa: BLE001 - never let a confirmation email break a registration
        logger.warning(
            "registration_confirmation_failed",
            extra={"extra_fields": {"participant_id": str(participant.id)}},
            exc_info=True,
        )
    notify_organiser_of_registration(
        db, participant, occ, event, amount=_format_amount(amount_cents, currency)
    )


# ---- organiser alert -------------------------------------------------------------------------

_ALERT_TITLE = "Nouvelle inscription — {title}"


def notify_organiser_of_registration(
    db: Session,
    participant: EventParticipant,
    occ: EventOccurrence,
    event: Event,
    *,
    amount: str | None = None,
) -> None:
    """Email the organiser each time someone registers, with what they entered (ADR-101)."""
    try:
        recipients = organiser_recipients(db, event)
        if not recipients:
            return
        phone = None
        if participant.user_id is not None:
            user = db.get(User, participant.user_id)
            phone = user.phone if user else None
        registered = len(_registered(db, occ.id))
        title = _ALERT_TITLE.format(title=event.title)
        context = {
            "title": title,
            "event_title": event.title,
            "event_date": format_when(db, occ, event),
            "name": participant.display_name,
            "email": participant.email,
            "phone": phone,
            "entry_code": participant.qr_code,
            "access": participant.access,
            "amount": amount,
            "matching": participant.is_matchable,
            "registered_count": registered,
            "capacity": occ.capacity,
            "manage_url": f"{get_settings().app_url}/occurrence/{occ.id}/checkin",
        }
        html = render_email("organiser_registration", "fr", context)
        body = f"{participant.display_name} s'est inscrit·e à {event.title}."
        for to in recipients:
            get_notification_provider().send(
                channel="email", to=to, title=title, body=body, html=html
            )
    except Exception:  # noqa: BLE001 - never let the organiser alert break a registration
        logger.warning(
            "organiser_alert_failed",
            extra={"extra_fields": {"participant_id": str(participant.id)}},
            exc_info=True,
        )


# ---- D-1 recap -------------------------------------------------------------------------------


def _registered(db: Session, occurrence_id) -> list[EventParticipant]:
    return list(
        db.execute(
            select(EventParticipant)
            .where(
                EventParticipant.occurrence_id == occurrence_id,
                EventParticipant.status == "registered",
            )
            .order_by(EventParticipant.display_name)
        ).scalars()
    )


def run_organiser_recaps(db: Session, now: datetime | None = None) -> dict[str, int]:
    """Send each organiser the list of people registered to their occurrences starting within the
    next 24 h, once per occurrence and recipient. Scraped events are skipped: New Here does not
    run them, so there is no admission list (ADR-036)."""
    now = now or datetime.now(UTC)
    rows = db.execute(
        select(EventOccurrence, Event)
        .join(Event, Event.id == EventOccurrence.event_id)
        .where(
            EventOccurrence.status == "scheduled",
            EventOccurrence.start_at > now,
            EventOccurrence.start_at <= now + RECAP_LEAD,
            Event.status == "published",
            Event.source_type != "scraper",
        )
    ).all()
    sent = 0
    for occ, event in rows:
        people = _registered(db, occ.id)
        for to in organiser_recipients(db, event):
            recipient = to.strip().lower()
            already = db.execute(
                select(JourneyMessage.id).where(
                    JourneyMessage.code == RECAP_CODE,
                    JourneyMessage.recipient == recipient,
                    JourneyMessage.occurrence_id == occ.id,
                )
            ).first()
            if already:
                continue
            title = f"Demain : {event.title} — {len(people)} inscrit·e·s"
            context = {
                "title": title,
                "event_title": event.title,
                "event_date": format_when(db, occ, event),
                "venue": ", ".join(p for p in (event.venue_name, event.address) if p) or None,
                "count": len(people),
                "people": [
                    {
                        "name": p.display_name,
                        "email": p.email,
                        "code": p.qr_code,
                        "access": p.access,
                    }
                    for p in people
                ],
                "manage_url": f"{get_settings().app_url}/occurrence/{occ.id}/checkin",
            }
            try:
                html = render_email("organiser_recap", "fr", context)
                get_notification_provider().send(
                    channel="email",
                    to=to,
                    title=title,
                    body=f"{len(people)} personne(s) inscrite(s) à {event.title}.",
                    html=html,
                )
            except Exception:  # noqa: BLE001 - one bad send must not stop the sweep
                logger.warning(
                    "organiser_recap_failed",
                    extra={"extra_fields": {"occurrence_id": str(occ.id)}},
                    exc_info=True,
                )
                continue
            db.add(
                JourneyMessage(
                    code=RECAP_CODE, recipient=recipient, occurrence_id=occ.id, sent_at=now
                )
            )
            sent += 1
    db.flush()
    return {"organiser_recaps": sent}
