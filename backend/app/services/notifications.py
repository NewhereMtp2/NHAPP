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
from app.models.organization import OrganizationMember, Partner
from app.models.user import User, UserRole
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

_TICKET_TITLE = {
    "fr": "Votre billet est confirmé",
    "en": "Your ticket is confirmed",
    "es": "Tu entrada está confirmada",
}
_TICKET_BODY = {
    "fr": "Merci ! Votre paiement pour « {title} » est confirmé.",
    "en": "Thank you! Your payment for “{title}” is confirmed.",
    "es": "¡Gracias! Tu pago por «{title}» está confirmado.",
}
_SUB_TITLE = {
    "fr": "Votre abonnement est actif",
    "en": "Your subscription is active",
    "es": "Tu suscripción está activa",
}
_SUB_BODY = {
    "fr": "Merci ! Votre abonnement NewHere est confirmé et actif.",
    "en": "Thank you! Your NewHere subscription is confirmed and active.",
    "es": "¡Gracias! Tu suscripción a NewHere está confirmada y activa.",
}
_PLAN_LABELS = {
    "monthly": {"fr": "Mensuel", "en": "Monthly", "es": "Mensual"},
    "semiannual": {"fr": "6 mois", "en": "6 months", "es": "6 meses"},
}
_WELCOME_TITLE = {
    "fr": "Bienvenue sur NewHere",
    "en": "Welcome to NewHere",
    "es": "Bienvenido a NewHere",
}
_WELCOME_BODY = {
    "fr": "Votre compte est créé. Découvrez les événements près de chez vous et les offres partenaires.",  # noqa: E501
    "en": "Your account is ready. Discover events near you and partner offers.",
    "es": "Tu cuenta está lista. Descubre eventos cerca de ti y ofertas de socios.",
}
_PARTNER_WELCOME_TITLE = {
    "fr": "Bienvenue sur NewHere Partenaires",
    "en": "Welcome to NewHere for partners",
    "es": "Bienvenido a NewHere para socios",
}
_PARTNER_WELCOME_BODY = {
    "fr": "Vous gérez désormais « {partner} » sur NewHere. Publiez vos événements et vos offres.",
    "en": "You now manage “{partner}” on NewHere. Publish your events and offers.",
    "es": "Ahora gestionas «{partner}» en NewHere. Publica tus eventos y ofertas.",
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
    db: Session, user: User, top_event_title: str, event_id: uuid.UUID | None = None
) -> tuple[Notification, NotificationDelivery | None]:
    """Create a localized recommendation notification and attempt email delivery. `event_id` is
    stamped into the payload so per-event anti-spam dedup is possible (ADR-051/067)."""
    locale = user.locale if user.locale in _RECO_TITLE else "fr"
    notif = create_notification(
        db,
        user.id,
        type="event_recommendation",
        channel="email",
        title=_RECO_TITLE[locale],
        body=_RECO_BODY[locale].format(title=top_event_title),
        payload={"event_title": top_event_title, "event_id": str(event_id) if event_id else None},
    )
    delivery = dispatch(db, notif, user)
    return notif, delivery


def _format_amount(amount_cents: int | None, currency: str | None) -> str | None:
    if not amount_cents:
        return None
    return f"{amount_cents / 100:.2f} {(currency or 'eur').upper()}"


def notify_ticket_confirmation(
    db: Session,
    *,
    user_id: uuid.UUID | None,
    email: str | None,
    event_title: str,
    event_date: str | None,
    amount_cents: int | None,
    currency: str | None,
    qr_code: str | None,
) -> None:
    """Confirm a paid ticket purchase (ADR-066). A member gets a localized notification via the
    standard layer (opt-in aware); an anonymous buyer (no account, public iframe) gets a direct
    FR email, mirroring the anonymous match path (ADR-050)."""
    payload = {
        "event_title": event_title,
        "event_date": event_date,
        "amount": _format_amount(amount_cents, currency),
        "qr_code": qr_code,
    }
    if user_id is not None:
        user = db.get(User, user_id)
        if user is None:
            return
        locale = user.locale if user.locale in _TICKET_TITLE else "fr"
        notif = create_notification(
            db,
            user_id,
            type="ticket_confirmation",
            channel="email",
            title=_TICKET_TITLE[locale],
            body=_TICKET_BODY[locale].format(title=event_title),
            payload=payload,
        )
        dispatch(db, notif, user)
        return
    if not email:
        return
    body = _TICKET_BODY["fr"].format(title=event_title)
    context = {"title": _TICKET_TITLE["fr"], "body": body, **payload}
    html = render_email("ticket_confirmation", "fr", context)
    get_notification_provider().send(
        channel="email", to=email, title=_TICKET_TITLE["fr"], body=body, html=html
    )


def notify_subscription_confirmation(
    db: Session, *, user_id: uuid.UUID, plan: str, period_end: datetime | None
) -> None:
    """Confirm an activated subscription (ADR-016). Account-only (subscribing requires login), so
    always the localized standard layer (opt-in aware). Best-effort — never breaks the webhook."""
    user = db.get(User, user_id)
    if user is None:
        return
    locale = user.locale if user.locale in _SUB_TITLE else "fr"
    payload = {
        "plan_label": _PLAN_LABELS.get(plan, {}).get(locale, plan),
        "period_end": period_end.date().isoformat() if period_end else None,
    }
    notif = create_notification(
        db,
        user_id,
        type="subscription_confirmation",
        channel="email",
        title=_SUB_TITLE[locale],
        body=_SUB_BODY[locale],
        payload=payload,
    )
    dispatch(db, notif, user)


def notify_welcome(db: Session, user: User) -> None:
    """Welcome email on account creation (ADR-071). Localized; best-effort — never blocks signup."""
    locale = user.locale if user.locale in _WELCOME_TITLE else "fr"
    notif = create_notification(
        db,
        user.id,
        type="welcome",
        channel="email",
        title=_WELCOME_TITLE[locale],
        body=_WELCOME_BODY[locale],
        payload={},
    )
    dispatch(db, notif, user)


_CONTENT_KIND = {
    "event": {"fr": "votre événement", "en": "your event", "es": "tu evento"},
    "offer": {"fr": "votre offre", "en": "your offer", "es": "tu oferta"},
}
_DECISION_APPROVED_TITLE = {
    "fr": "Contenu validé",
    "en": "Content approved",
    "es": "Contenido aprobado",
}
_DECISION_APPROVED_BODY = {
    "fr": "Bonne nouvelle : {kind} « {title} » a été validé par NewHere et est désormais visible.",
    "en": "Good news: {kind} “{title}” was approved by NewHere and is now visible.",
    "es": "Buenas noticias: {kind} «{title}» fue aprobado por NewHere y ya es visible.",
}
_DECISION_REJECTED_TITLE = {
    "fr": "Contenu refusé",
    "en": "Content rejected",
    "es": "Contenido rechazado",
}
_DECISION_REJECTED_BODY = {
    "fr": "{kind} « {title} » n'a pas été validé. Motif : {reason}. Vous pouvez le corriger et le "
    "soumettre à nouveau.",
    "en": "{kind} “{title}” was not approved. Reason: {reason}. You can edit it and resubmit.",
    "es": "{kind} «{title}» no fue aprobado. Motivo: {reason}. Puedes corregirlo y reenviarlo.",
}


def notify_partner_content_decision(
    db: Session,
    *,
    partner_id: uuid.UUID,
    kind: str,
    title: str,
    approved: bool,
    reason: str | None = None,
) -> None:
    """Email the partner's members when an event/offer is approved or rejected (ADR-072).

    Best-effort and transactional (like the welcome mails): one localized notification per member.
    """
    partner = db.get(Partner, partner_id)
    if partner is None:
        return
    member_ids = list(
        db.execute(
            select(OrganizationMember.user_id).where(
                OrganizationMember.organization_id == partner.organization_id
            )
        ).scalars()
    )
    for uid in member_ids:
        user = db.get(User, uid)
        if user is None:
            continue
        locale = user.locale if user.locale in _DECISION_APPROVED_TITLE else "fr"
        kind_label = _CONTENT_KIND[kind][locale]
        if approved:
            body = _DECISION_APPROVED_BODY[locale].format(kind=kind_label, title=title)
            notif = create_notification(
                db,
                uid,
                type="partner_content_decision",
                channel="email",
                title=_DECISION_APPROVED_TITLE[locale],
                body=body,
                payload={"kind": kind, "title": title, "approved": True},
            )
        else:
            body = _DECISION_REJECTED_BODY[locale].format(
                kind=kind_label, title=title, reason=reason or ""
            )
            notif = create_notification(
                db,
                uid,
                type="partner_content_decision",
                channel="email",
                title=_DECISION_REJECTED_TITLE[locale],
                body=body,
                payload={"kind": kind, "title": title, "approved": False, "reason": reason},
            )
        dispatch(db, notif, user)


_REFUNDS_TITLE = {
    "fr": "Remboursements à traiter",
    "en": "Refunds to process",
    "es": "Reembolsos a procesar",
}
_REFUNDS_BODY = {
    "fr": "Un partenaire a archivé l'événement payant « {title} » : {count} participant·e·s sont à "
    "rembourser. Retrouvez la liste (avec les références Stripe) dans le back-office.",
    "en": "A partner archived the paid event “{title}”: {count} attendee(s) need a refund. The "
    "list (with Stripe references) is in the back-office.",
    "es": "Un socio archivó el evento de pago «{title}»: {count} asistentes a reembolsar. La lista "
    "(con referencias de Stripe) está en el back-office.",
}


def notify_newhere_refunds_needed(db: Session, *, event, refund_count: int) -> None:
    """Email NewHere admins in the event's city that a partner-archived paid event needs refunds
    (ADR-073). Best-effort."""
    admin_ids = list(
        db.execute(
            select(UserRole.user_id).where(
                UserRole.role.in_(("admin", "super_admin")),
                (UserRole.city_id == event.city_id) | (UserRole.city_id.is_(None)),
            )
        ).scalars()
    )
    for uid in set(admin_ids):
        user = db.get(User, uid)
        if user is None:
            continue
        locale = user.locale if user.locale in _REFUNDS_TITLE else "fr"
        notif = create_notification(
            db,
            uid,
            type="newhere_refunds_needed",
            channel="email",
            title=_REFUNDS_TITLE[locale],
            body=_REFUNDS_BODY[locale].format(title=event.title, count=refund_count),
            payload={"event_id": str(event.id), "refund_count": refund_count},
        )
        dispatch(db, notif, user)


def notify_partner_welcome(db: Session, *, user_id: uuid.UUID, partner_name: str) -> None:
    """Welcome email when a partner is onboarded via invitation accept (ADR-071). Best-effort."""
    user = db.get(User, user_id)
    if user is None:
        return
    locale = user.locale if user.locale in _PARTNER_WELCOME_TITLE else "fr"
    notif = create_notification(
        db,
        user_id,
        type="partner_welcome",
        channel="email",
        title=_PARTNER_WELCOME_TITLE[locale],
        body=_PARTNER_WELCOME_BODY[locale].format(partner=partner_name),
        payload={"partner_name": partner_name},
    )
    dispatch(db, notif, user)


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
