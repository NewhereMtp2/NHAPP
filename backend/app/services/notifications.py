"""Notification creation + channel dispatch (ADR-020/022).

A Notification row is the channel-agnostic record (and the in-app feed item). Email
delivery is attempted only if the user opted in (notification_preferences). Every push is
localized to the user's locale.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.logging import get_logger
from app.models.notification import (
    Notification,
    NotificationDelivery,
    NotificationPreference,
)
from app.models.user import User
from app.providers.notifications import get_notification_provider
from app.services.email_render import render_email

logger = get_logger("app.notifications")

_RECO_TITLE = {
    "fr": "Des événements pour vous",
    "en": "Events picked for you",
    "es": "Eventos para ti",
}
_RECO_BODY = {
    "fr": "Découvrez « {title} » et d'autres événements recommandés.",
    "en": "Check out “{title}” and other recommended events.",
    "es": "Descubre «{title}» y otros eventos recomendados.",
}


def get_or_create_preferences(db: Session, user_id: uuid.UUID) -> NotificationPreference:
    pref = db.get(NotificationPreference, user_id)
    if pref is None:
        pref = NotificationPreference(user_id=user_id)
        db.add(pref)
        db.flush()
    return pref


def update_preferences(db: Session, user_id: uuid.UUID, fields: dict) -> NotificationPreference:
    pref = get_or_create_preferences(db, user_id)
    for key in ("whatsapp_enabled", "email_enabled", "push_enabled", "in_app_enabled"):
        if fields.get(key) is not None:
            setattr(pref, key, fields[key])
    db.flush()
    return pref


def list_notifications(db: Session, user_id: uuid.UUID) -> list[Notification]:
    return list(
        db.execute(
            select(Notification)
            .where(Notification.user_id == user_id)
            .order_by(Notification.created_at.desc())
        ).scalars()
    )


def create_notification(
    db: Session,
    user_id: uuid.UUID,
    *,
    type: str,
    channel: str,
    title: str,
    body: str,
    payload: dict | None = None,
) -> Notification:
    notif = Notification(
        user_id=user_id,
        type=type,
        channel=channel,
        status="pending",
        title=title,
        body=body,
        payload=payload or {},
    )
    db.add(notif)
    db.flush()
    return notif


def dispatch(db: Session, notification: Notification, user: User) -> NotificationDelivery | None:
    """Deliver via the notification's channel, respecting opt-ins. Logs the attempt."""
    pref = get_or_create_preferences(db, user.id)
    channel = notification.channel
    enabled = {
        "email": pref.email_enabled,
        "whatsapp": pref.whatsapp_enabled,
        "push": pref.push_enabled,
        "in_app": pref.in_app_enabled,
    }.get(channel, False)

    if not enabled:
        notification.status = "skipped"
        logger.info(
            "notification_skipped",
            extra={"extra_fields": {"channel": channel, "type": notification.type}},
        )
        return None  # opt-out respected: no delivery

    # Every email is generated via MJML (ADR-040); context = payload + the localized strings.
    context = {
        **(notification.payload or {}),
        "title": notification.title,
        "body": notification.body,
    }
    html = render_email(notification.type, user.locale, context)

    result = get_notification_provider().send(
        channel=channel,
        to=user.email,
        title=notification.title,
        body=notification.body,
        html=html,
    )
    delivery = NotificationDelivery(
        notification_id=notification.id,
        channel=channel,
        provider=result.provider,
        provider_message_id=result.provider_message_id,
        status=result.status,
        payload=result.rendered,
    )
    db.add(delivery)
    now = datetime.now(UTC)
    if result.status == "failed":
        notification.status = "failed"
        notification.failed_at = now
        notification.error_message = str(result.rendered.get("error", "delivery failed"))
    else:
        notification.status = "sent"
        notification.sent_at = now
    db.flush()
    logger.info(
        "notification_dispatched",
        extra={
            "extra_fields": {
                "channel": channel,
                "type": notification.type,
                "provider": result.provider,
                "status": result.status,
            }
        },
    )
    return delivery


def notify_recommendation(
    db: Session, user: User, top_event_title: str
) -> tuple[Notification, NotificationDelivery | None]:
    """Create a localized recommendation notification and attempt email delivery."""
    locale = user.locale if user.locale in _RECO_TITLE else "fr"
    notif = create_notification(
        db,
        user.id,
        type="event_recommendation",
        channel="email",
        title=_RECO_TITLE[locale],
        body=_RECO_BODY[locale].format(title=top_event_title),
        payload={"event_title": top_event_title},
    )
    delivery = dispatch(db, notif, user)
    return notif, delivery


def send_pending(db: Session) -> int:
    pending = (
        db.execute(select(Notification).where(Notification.status == "pending")).scalars().all()
    )
    for notif in pending:
        user = db.get(User, notif.user_id)
        if user is not None:
            dispatch(db, notif, user)
    logger.info("notifications_send_pending", extra={"extra_fields": {"count": len(pending)}})
    return len(pending)
