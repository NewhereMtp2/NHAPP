"""Attach guest purchases to an account (ADR-092).

Two paths:
- **Automatic**, at account creation: every guest admission (`event_participants`) and order
  (`event_orders`) made with the account's email is attached to it.
- **Manual**, « Je ne trouve pas mon billet »: the member gives the email used at purchase (e.g. a
  different Google address); a 6-digit code mailed there proves ownership, then the same attach
  runs for that email. 15-minute validity, single use, 5 attempts, resend after 30 seconds.
"""

from __future__ import annotations

import hashlib
import hmac
import secrets
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.analytics import track
from app.core.config import get_settings
from app.core.errors import problem
from app.core.logging import get_logger
from app.models.participant import EventParticipant
from app.models.payment import EventOrder
from app.models.user import PurchaseLinkCode, User

logger = get_logger("app.purchase_linking")

CODE_TTL = timedelta(minutes=15)
RESEND_AFTER = timedelta(seconds=30)
MAX_ATTEMPTS = 5

_SUBJECT = {
    "fr": "Votre code pour retrouver votre billet New Here",
    "en": "Your code to find your New Here ticket",
    "es": "Tu código para recuperar tu entrada New Here",
}
_BODY = {
    "fr": "Votre code : {code}\n\nIl est valable 15 minutes. Si vous n'avez rien demandé, "
    "ignorez cet email.",
    "en": "Your code: {code}\n\nIt is valid for 15 minutes. If you didn't ask for it, ignore "
    "this email.",
    "es": "Tu código: {code}\n\nEs válido durante 15 minutos. Si no lo has pedido, ignora "
    "este correo.",
}


def _norm(email: str) -> str:
    return email.strip().lower()


def _hash(code: str) -> str:
    key = get_settings().jwt_secret.encode()
    return hmac.new(key, code.encode(), hashlib.sha256).hexdigest()


def attach_guest_purchases(db: Session, user: User, email: str, *, source: str) -> int:
    """Attach every unowned admission/order bought with `email` to `user`. An admission for an
    occurrence the member already holds is left alone (one seat per member per occurrence)."""
    target = _norm(email)
    held = set(
        db.execute(
            select(EventParticipant.occurrence_id).where(EventParticipant.user_id == user.id)
        ).scalars()
    )
    attached = 0
    matching_consented = False
    participants = db.execute(
        select(EventParticipant).where(
            EventParticipant.user_id.is_(None), func.lower(EventParticipant.email) == target
        )
    ).scalars()
    for p in participants:
        if p.occurrence_id in held:
            continue
        p.user_id = user.id
        held.add(p.occurrence_id)
        if p.is_matchable:
            matching_consented = True
        attached += 1
    orders = db.execute(
        select(EventOrder).where(
            EventOrder.user_id.is_(None), func.lower(EventOrder.email) == target
        )
    ).scalars()
    for o in orders:
        o.user_id = user.id
        attached += 1
    if matching_consented:
        # The guest ticked matching + its distinct consent at purchase (ADR-096): it carries over.
        from app.models.user import UserProfile

        profile = db.get(UserProfile, user.id)
        if profile is not None and profile.matching_consent_at is None:
            profile.matching_consent_at = datetime.now(UTC)
    db.flush()
    if attached:
        track("purchase_linked", {"user_id": str(user.id), "source": source, "count": attached})
    return attached


def request_code(db: Session, user: User, email: str) -> None:
    """Mail a 6-digit code to `email`. Answers the same whether or not purchases exist there, so
    the endpoint can't be used to probe who bought what."""
    from app.providers.notifications import get_notification_provider

    target = _norm(email)
    now = datetime.now(UTC)
    last = db.execute(
        select(PurchaseLinkCode)
        .where(PurchaseLinkCode.user_id == user.id, PurchaseLinkCode.email == target)
        .order_by(PurchaseLinkCode.created_at.desc())
        .limit(1)
    ).scalar_one_or_none()
    if last is not None and last.created_at and now - last.created_at < RESEND_AFTER:
        raise problem("code_resend_too_soon")

    code = f"{secrets.randbelow(1_000_000):06d}"
    db.add(
        PurchaseLinkCode(
            user_id=user.id, email=target, code_hash=_hash(code), expires_at=now + CODE_TTL
        )
    )
    db.flush()
    locale = user.locale if user.locale in _SUBJECT else "fr"
    get_notification_provider().send(
        channel="email",
        to=target,
        title=_SUBJECT[locale],
        body=_BODY[locale].format(code=code),
    )


def confirm_code(db: Session, user: User, email: str, code: str) -> int:
    target = _norm(email)
    entry = db.execute(
        select(PurchaseLinkCode)
        .where(
            PurchaseLinkCode.user_id == user.id,
            PurchaseLinkCode.email == target,
            PurchaseLinkCode.used_at.is_(None),
        )
        .order_by(PurchaseLinkCode.created_at.desc())
        .limit(1)
    ).scalar_one_or_none()
    now = datetime.now(UTC)
    if entry is None or entry.expires_at <= now:
        raise problem("code_expired")
    if entry.attempts >= MAX_ATTEMPTS:
        raise problem("code_too_many_attempts")
    if not hmac.compare_digest(entry.code_hash, _hash(code.strip())):
        entry.attempts += 1
        db.flush()
        if entry.attempts >= MAX_ATTEMPTS:
            raise problem("code_too_many_attempts")
        raise problem("code_invalid")
    entry.used_at = now
    return attach_guest_purchases(db, user, target, source="manual")
