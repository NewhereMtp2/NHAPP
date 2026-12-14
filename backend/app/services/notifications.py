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

from app.core.config import get_settings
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
    "fr": "« {title} » pourrait vraiment vous plaire — et ce n'est qu'un début. D'autres "
    "événements choisis d'après vos centres d'intérêt vous attendent dans l'application, et "
    "réserver votre place ne prend que quelques secondes.",
    "en": "You might really enjoy “{title}” — and it's only the beginning. More events picked from "
    "your interests are waiting in the app, and booking a spot takes just a few seconds.",
    "es": "«{title}» podría gustarte de verdad, y es solo el comienzo. Otros eventos elegidos "
    "según tus intereses te esperan en la aplicación, y reservar tu plaza solo lleva unos "
    "segundos.",
}

_TICKET_TITLE = {
    "fr": "Votre billet est confirmé",
    "en": "Your ticket is confirmed",
    "es": "Tu entrada está confirmada",
}
# M4 subject (porte B, ADR-093): « Votre billet pour [événement] ».
_GUEST_TICKET_TITLE = {
    "fr": "Votre billet pour {title}",
    "en": "Your ticket for {title}",
    "es": "Tu entrada para {title}",
}
_TICKET_BODY = {
    "fr": "Merci pour votre achat ! Votre paiement pour « {title} » est bien confirmé et votre "
    "place est réservée. Le récapitulatif ci-dessous fait office de justificatif : conservez cet "
    "email et présentez-le le jour de l'événement — nous avons hâte de vous y accueillir.",
    "en": "Thank you for your purchase! Your payment for “{title}” is confirmed and your spot is "
    "booked. The recap below is your proof of registration: keep this email and show it on the "
    "day of the event. We can't wait to see you there.",
    "es": "¡Gracias por tu compra! Tu pago por «{title}» está confirmado y tu plaza reservada. El "
    "resumen siguiente es tu comprobante: guarda este correo y muéstralo el día del evento. "
    "Tenemos muchas ganas de recibirte.",
}
_SUB_TITLE = {
    "fr": "Votre abonnement est actif",
    "en": "Your subscription is active",
    "es": "Tu suscripción está activa",
}
_SUB_BODY = {
    "fr": "Merci de votre confiance ! Votre abonnement NewHere est confirmé et actif. Vous avez "
    "désormais accès à toutes les recommandations d'événements, aux inscriptions et aux rencontres "
    "après les événements. Il ne vous reste plus qu'à explorer ce qui se passe près de chez vous.",
    "en": "Thank you for subscribing! Your NewHere subscription is now active, unlocking all event "
    "recommendations, registrations and post-event matching. All that's left is to explore what's "
    "happening near you.",
    "es": "¡Gracias por tu confianza! Tu suscripción a NewHere ya está activa y te da acceso a "
    "todas las recomendaciones de eventos, inscripciones y conexiones tras los eventos. Solo queda "
    "explorar lo que ocurre cerca de ti.",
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
    "fr": "Votre compte est prêt, bienvenue parmi nous ! NewHere vous aide à découvrir les "
    "événements près de chez vous, à y rencontrer des personnes qui partagent vos centres "
    "d'intérêt et à profiter des services et produits de nos partenaires locaux. Commencez dès "
    "maintenant en "
    "explorant la sélection d'événements que nous avons préparée pour vous.",
    "en": "Your account is ready — welcome aboard! NewHere helps you discover events near you, "
    "meet people who share your interests and enjoy deals from our local partners. Start right now "
    "browsing the selection of events we've lined up for you.",
    "es": "Tu cuenta está lista, ¡bienvenido/a! NewHere te ayuda a descubrir eventos cerca de ti, "
    "a conocer a personas con tus mismos intereses y a disfrutar de las ofertas de nuestros socios "
    "locales. Empieza ahora mismo explorando la selección de eventos que hemos preparado para ti.",
}
_PARTNER_WELCOME_TITLE = {
    "fr": "Bienvenue sur NewHere Partenaires",
    "en": "Welcome to NewHere for partners",
    "es": "Bienvenido a NewHere para socios",
}
_PARTNER_WELCOME_BODY = {
    "fr": "Bienvenue ! Vous gérez désormais « {partner} » sur NewHere. Depuis votre espace "
    "partenaire, vous pouvez publier vos événements et vos Services & Produits, suivre les "
    "inscriptions et "
    "toucher une communauté de membres locaux. Votre premier contenu peut être en ligne dès "
    "aujourd'hui — nous le validons rapidement.",
    "en": "Welcome! You now manage “{partner}” on NewHere. From your partner space you can publish "
    "events and offers, track registrations and reach a community of local members. Your first "
    "listing can go live today — we review submissions quickly.",
    "es": "¡Bienvenido/a! Ahora gestionas «{partner}» en NewHere. Desde tu espacio de socio puedes "
    "publicar eventos y ofertas, seguir las inscripciones y llegar a una comunidad de miembros "
    "locales. Tu primer contenido puede estar en línea hoy mismo: lo revisamos enseguida.",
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
            turned_on = fields[key] and not getattr(pref, key)
            setattr(pref, key, fields[key])
            if turned_on:
                from app.core.analytics import track

                track(
                    "notification_optin",
                    {"user_id": str(user_id), "channel": key.removesuffix("_enabled")},
                )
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
    holder_name: str | None = None,
    venue: str | None = None,
    locale: str = "fr",
    activation_url: str | None = None,
    extra: dict | None = None,
) -> None:
    """Confirm a paid ticket purchase (ADR-066). A member gets a localized notification via the
    standard layer (opt-in aware); an anonymous buyer (no account, public iframe) gets a direct
    FR email, mirroring the anonymous match path (ADR-050).

    The email doubles as the proof of registration (ADR-076): there is no "my ticket" screen to
    link to, so it carries the full recap — who, what, when, where, how much — and `qr_code` is
    presented as the entry code it actually is, not as an opaque payment reference."""
    payload = {
        "event_title": event_title,
        "event_date": event_date,
        "amount": _format_amount(amount_cents, currency),
        "qr_code": qr_code,
        "holder_name": holder_name,
        "venue": venue,
        # Porte B M4 (ADR-093): a guest buyer gets « Activer mon espace » in their language.
        "activation_url": activation_url,
        # ADR-101: QR image, map link, important info, conditions, organiser contact.
        **(extra or {}),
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
    loc = locale if locale in _TICKET_TITLE else "fr"
    title = _GUEST_TICKET_TITLE[loc].format(title=event_title)
    body = _TICKET_BODY[loc].format(title=event_title)
    context = {"title": title, "body": body, **payload}
    html = render_email("ticket_confirmation", loc, context)
    get_notification_provider().send(channel="email", to=email, title=title, body=body, html=html)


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
    "offer": {
        "fr": "votre Service & Produit",
        "en": "your service or product",
        "es": "tu servicio o producto",
    },
}
_DECISION_APPROVED_TITLE = {
    "fr": "Contenu validé",
    "en": "Content approved",
    "es": "Contenido aprobado",
}
_DECISION_APPROVED_BODY = {
    "fr": "Bonne nouvelle : {kind} « {title} » a été validé par l'équipe NewHere et est désormais "
    "visible par les membres. Vous pouvez suivre son activité à tout moment depuis votre espace "
    "partenaire.",
    "en": "Good news: {kind} “{title}” has been approved by the NewHere team and is now visible to "
    "members. You can follow its activity anytime from your partner space.",
    "es": "Buenas noticias: {kind} «{title}» ha sido aprobado por el equipo de NewHere y ya es "
    "visible para los miembros. Puedes seguir su actividad en cualquier momento desde tu espacio "
    "de socio.",
}
_DECISION_REJECTED_TITLE = {
    "fr": "Contenu refusé",
    "en": "Content rejected",
    "es": "Contenido rechazado",
}
_DECISION_REJECTED_BODY = {
    "fr": "Nous n'avons pas pu valider {kind} « {title} » pour le moment. Motif indiqué par "
    "l'équipe : {reason}. Corrigez-le en tenant compte de cette remarque puis soumettez-le à "
    "nouveau — nous le réexaminerons rapidement.",
    "en": "We couldn't approve {kind} “{title}” for now. Reason given by the team: {reason}. Edit "
    "it with this in mind and resubmit — we'll review it again shortly.",
    "es": "No hemos podido aprobar {kind} «{title}» por ahora. Motivo indicado por el equipo: "
    "{reason}. Corrígelo teniendo esto en cuenta y vuelve a enviarlo; lo revisaremos de nuevo "
    "enseguida.",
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
    "fr": "L'événement payant « {title} » vient d'être archivé, et {count} participant·e·s "
    "doivent être remboursé·e·s. Voici le récapitulatif ; chaque ligne pointe vers le paiement "
    "Stripe correspondant, où le remboursement se déclenche.",
    "en": "The paid event “{title}” has just been archived, and {count} attendee(s) need to be "
    "refunded. Here is the recap; each line links to the matching Stripe payment, where the "
    "refund is issued.",
    "es": "El evento de pago «{title}» acaba de archivarse, y {count} asistentes deben ser "
    "reembolsados. Este es el resumen; cada línea enlaza con el pago de Stripe correspondiente, "
    "donde se emite el reembolso.",
}
_REFUNDS_UNLINKED = {
    "fr": "Pas de référence Stripe — à retrouver manuellement.",
    "en": "No Stripe reference — look it up manually.",
    "es": "Sin referencia de Stripe — búscalo manualmente.",
}


def stripe_payment_url(payment_intent_id: str) -> str:
    """Deep link to a payment in the Stripe dashboard, where the operator hits Refund. Test-mode
    keys live under /test/ — read from the configured key so a staging email doesn't send an
    operator to the live dashboard."""
    prefix = "/test" if get_settings().stripe_secret_key.startswith("sk_test_") else ""
    return f"https://dashboard.stripe.com{prefix}/payments/{payment_intent_id}"


def notify_newhere_refunds_needed(db: Session, *, event, refunds: list[dict]) -> None:
    """Email NewHere admins in the event's city the list of people to refund after a paid event was
    archived (ADR-073/ADR-076). Each line carries the attendee, the amount and a one-click Stripe
    link, so the operator never has to reconcile by hand. Best-effort."""
    from app.services.events import list_event_orders_unchecked

    # Refund entries carry order_id (occurrences._cancel_and_refund_occurrence); the order row is
    # where the holder name, currency and Stripe reference live.
    by_order = {str(o["order_id"]): o for o in list_event_orders_unchecked(db, event.id)}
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
        lines = []
        for r in refunds:
            order = by_order.get(str(r.get("order_id"))) or {}
            intent = order.get("stripe_payment_intent_id")
            lines.append(
                {
                    "name": order.get("holder_name") or r.get("email") or "—",
                    "email": r.get("email"),
                    "amount": _format_amount(r.get("amount_cents"), order.get("currency") or "eur"),
                    "url": stripe_payment_url(intent) if intent else None,
                    "fallback": _REFUNDS_UNLINKED[locale],
                }
            )
        notif = create_notification(
            db,
            uid,
            type="newhere_refunds_needed",
            channel="email",
            title=_REFUNDS_TITLE[locale],
            body=_REFUNDS_BODY[locale].format(title=event.title, count=len(refunds)),
            payload={
                "event_id": str(event.id),
                "event_title": event.title,
                "refund_count": len(refunds),
                "refunds": lines,
            },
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
