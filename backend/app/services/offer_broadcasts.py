"""Back-office offer broadcast (ADR-026).

A NewHere admin pushes an offer to a selected audience (all / manual subset / filtered by city,
preferred categories, language). Email carries the admin's free text translated per recipient
(ADR-022); WhatsApp uses an approved template whose variable is the translated offer title (free
text is forbidden proactively on WhatsApp, ADR-020). The send reuses the notification abstraction
(one `notifications` row per recipient, dispatched respecting opt-ins) and is audited in
`offer_broadcasts`. In dev every channel is delivered as email to Mailpit (ADR-040).
"""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session
from sqlalchemy.sql import Select

from app.api.deps import CurrentUser
from app.core.authz import assert_same_city, filter_by_city
from app.core.errors import problem
from app.core.logging import get_logger
from app.models.category import Category, UserCategoryPreference
from app.models.offer import Offer, OfferBroadcast
from app.models.user import User
from app.providers.llm import get_llm_provider
from app.schemas.offer import OfferBroadcastAudience, OfferBroadcastRequest
from app.services.notifications import create_notification, dispatch

logger = get_logger("app.offer_broadcasts")

# Localized email subject + WhatsApp template body (the offer title fills the variable).
_SUBJECT = {
    "fr": "Nouvelle offre : {title}",
    "en": "New offer: {title}",
    "es": "Nueva oferta: {title}",
}
_WHATSAPP_BODY = {
    "fr": "Nouvelle offre près de chez vous : {title}.",
    "en": "A new offer near you: {title}.",
    "es": "Nueva oferta cerca de ti: {title}.",
}


def _loc(table: dict[str, str], locale: str) -> str:
    return table.get(locale, table["fr"])


def _resolve_audience(
    db: Session, current_user: CurrentUser, audience: OfferBroadcastAudience
) -> list[User]:
    """Materialize the recipient list, always bounded by the admin's accessible cities."""
    stmt: Select = filter_by_city(select(User), User, current_user)
    stmt = stmt.where(User.status == "active")

    if audience.scope == "manual":
        if not audience.user_ids:
            return []
        stmt = stmt.where(User.id.in_(audience.user_ids))
    elif audience.scope == "filtered":
        if audience.city_id is not None:
            assert_same_city(current_user, audience.city_id)
            stmt = stmt.where(User.city_id == audience.city_id)
        if audience.locale:
            stmt = stmt.where(User.locale == audience.locale)
        if audience.categories:
            stmt = (
                stmt.join(UserCategoryPreference, UserCategoryPreference.user_id == User.id)
                .join(Category, Category.id == UserCategoryPreference.category_id)
                .where(Category.slug.in_(audience.categories))
                .distinct()
            )
    # scope == "all": city-bounded, no further filter.
    return list(db.execute(stmt).scalars())


def broadcast_offer(
    db: Session, current_user: CurrentUser, offer_id: uuid.UUID, req: OfferBroadcastRequest
) -> OfferBroadcast:
    offer = db.get(Offer, offer_id)
    visible = offer is not None and (
        current_user.can_access_all_cities or offer.city_id in current_user.allowed_city_ids
    )
    if offer is None or not visible:
        raise problem("offer_not_found")

    if req.channel not in ("email", "whatsapp"):
        raise problem("invalid_channel")
    if req.channel == "email" and not req.email_body:
        raise problem("broadcast_body_required")
    if req.channel == "whatsapp" and req.template_id is None:
        raise problem("broadcast_template_required")

    recipients = _resolve_audience(db, current_user, req.audience)
    llm = get_llm_provider()
    payload = {"offer_id": str(offer.id), "offer_title": offer.title}

    for user in recipients:
        title = _loc(_SUBJECT, user.locale).format(title=offer.title)
        if req.channel == "email":
            assert req.email_body is not None
            body = llm.translate(req.email_body, user.locale)  # free text per recipient (ADR-022)
        else:
            translated_title = llm.translate(offer.title, user.locale)  # template variable
            body = _loc(_WHATSAPP_BODY, user.locale).format(title=translated_title)
        notif = create_notification(
            db,
            user.id,
            type="offer_broadcast",
            channel=req.channel,
            title=title,
            body=body,
            payload=payload,
        )
        dispatch(db, notif, user)  # respects opt-ins; dev_email → Mailpit (ADR-040)

    broadcast = OfferBroadcast(
        offer_id=offer.id,
        created_by=current_user.id,
        channel=req.channel,
        email_body=req.email_body,
        email_body_locale=req.email_body_locale if req.channel == "email" else None,
        template_id=req.template_id,
        audience_filter=req.audience.model_dump(mode="json", exclude_none=True),
        recipient_count=len(recipients),
        status="sent",
    )
    db.add(broadcast)
    db.flush()
    logger.info(
        "offer_broadcast_sent",
        extra={
            "extra_fields": {
                "broadcast_id": str(broadcast.id),
                "offer_id": str(offer.id),
                "channel": req.channel,
                "recipient_count": broadcast.recipient_count,
                "scope": req.audience.scope,
            }
        },
    )
    return broadcast
