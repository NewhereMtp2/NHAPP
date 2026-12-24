"""Porte B — guest purchase from a partner link (ADR-093).

The purchase never depends on an account: a guest gives first name + email, ticks « 18 ans ou
plus » + CGV, and pays (or registers, when free). The partner's tracking code (`?ref=`) rides on
the purchase, then on the account if the buyer activates it. An email already tied to an account
attaches the purchase to that account straight away.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.analytics import track
from app.core.errors import problem
from app.core.tenancy import resolve_current_city
from app.models.event import Event, EventOccurrence
from app.models.organization import Partner
from app.models.participant import EventParticipant, EventWaitlistEntry
from app.models.payment import EventOrder
from app.models.user import User
from app.services.partner_visibility import partner_hidden

LOCALES = ("fr", "en", "es")


def normalize_locale(locale: str | None) -> str:
    return locale if locale in LOCALES else "fr"


def require_guest_consent(adult_confirmed: bool, terms_accepted: bool) -> datetime:
    """The app is closed to minors on both doors: no purchase without both boxes."""
    if not (adult_confirmed and terms_accepted):
        raise problem("adult_confirmation_required")
    return datetime.now(UTC)


def resolve_ref(db: Session, ref: str | None) -> Partner | None:
    """The partner behind a `?ref=` code, in the active city. An unknown code, or the code of a
    suspended or archived partner, is ignored — a typo in a shared link must never block a
    purchase. Case and spaces do not matter (ADR-111)."""
    from app.services.partner_code import normalize_code

    code = normalize_code(ref)
    if not code:
        return None
    city = resolve_current_city(db)
    return db.execute(
        select(Partner).where(
            func.upper(Partner.ref_code) == code,
            Partner.city_id == city.id,
            Partner.status == "active",
        )
    ).scalar_one_or_none()


def account_for_email(db: Session, email: str | None) -> User | None:
    if not email:
        return None
    return db.execute(
        select(User).where(func.lower(User.email) == email.strip().lower(), User.status == "active")
    ).scalar_one_or_none()


def guest_consent_for(db: Session, email: str) -> bool:
    """True when this email ticked 18+ and CGV on a guest purchase — activating the account
    afterwards then needs no second round of boxes (« Activez votre espace en 1 clic »)."""
    target = email.strip().lower()
    for model in (EventOrder, EventParticipant):
        hit = db.execute(
            select(model.id)
            .where(
                func.lower(model.email) == target,
                model.adult_confirmed_at.is_not(None),
                model.terms_accepted_at.is_not(None),
            )
            .limit(1)
        ).scalar_one_or_none()
        if hit is not None:
            return True
    return False


def first_referral(db: Session, email: str) -> uuid.UUID | None:
    """The partner of the earliest guest purchase made with this email (first one wins)."""
    target = email.strip().lower()
    candidates = []
    for model in (EventOrder, EventParticipant):
        row = db.execute(
            select(model.ref_partner_id, model.created_at)
            .where(func.lower(model.email) == target, model.ref_partner_id.is_not(None))
            .order_by(model.created_at)
            .limit(1)
        ).first()
        if row is not None:
            candidates.append(row)
    if not candidates:
        return None
    return min(candidates, key=lambda r: r[1])[0]


def apply_referral(user: User, partner_id: uuid.UUID | None) -> None:
    """Attribution is definitive: only the first partner is kept."""
    if partner_id is not None and user.referral_partner_id is None:
        user.referral_partner_id = partner_id


def join_waitlist(
    db: Session, occurrence_id: uuid.UUID, email: str, locale: str | None, ref: str | None
) -> EventWaitlistEntry:
    """« Prévenez-moi » on a sold-out occurrence. Idempotent per (occurrence, email)."""
    occ = db.get(EventOccurrence, occurrence_id)
    event = db.get(Event, occ.event_id) if occ is not None else None
    if (
        occ is None
        or event is None
        or event.status != "published"
        or partner_hidden(db, event.partner_id)
    ):
        raise problem("occurrence_not_found")
    address = email.strip().lower()
    existing = db.execute(
        select(EventWaitlistEntry).where(
            EventWaitlistEntry.occurrence_id == occurrence_id,
            EventWaitlistEntry.email == address,
        )
    ).scalar_one_or_none()
    if existing is not None:
        return existing
    partner = resolve_ref(db, ref)
    entry = EventWaitlistEntry(
        occurrence_id=occurrence_id,
        email=address,
        locale=normalize_locale(locale),
        ref_partner_id=partner.id if partner else None,
    )
    db.add(entry)
    db.flush()
    track("waitlist_joined", {"occurrence_id": str(occurrence_id)})
    return entry
