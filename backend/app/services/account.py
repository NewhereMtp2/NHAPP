"""Account self-service: RGPD data export + account deletion (ADR-015/053).

Deletion is **immediate anonymization**, not a hard delete: the `users` row is kept as a
scrubbed tombstone (`status='anonymized'`) so accounting/payment records (ADR-016/017) keep a
stable but anonymized link (`user_id` → tombstone), satisfying retention obligations. PII-bearing
owned data is scrubbed or deleted; financial amounts are retained. Idempotent.
"""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.errors import problem
from app.models.category import Category, UserCategoryPreference
from app.models.moderation import UserBlock
from app.models.notification import Notification, NotificationDelivery, NotificationPreference
from app.models.offer import OfferRedemption
from app.models.organization import OrganizationMember
from app.models.participant import EventParticipant
from app.models.payment import EventOrder
from app.models.subscription import Subscription
from app.models.user import BetaSurveyResponse, User, UserProfile, UserRole

_SCRUBBED_NAME = "Utilisateur supprimé"
_SCRUBBED_HOLDER = "Participant supprimé"


def _iso(value: datetime | None) -> str | None:
    return value.isoformat() if value is not None else None


def export_account(db: Session, user: User) -> dict[str, Any]:
    """Assemble a full JSON-serializable dump of everything the user owns (RGPD access, ADR-015)."""
    profile = db.get(UserProfile, user.id)
    pref = db.get(NotificationPreference, user.id)

    category_slugs = list(
        db.execute(
            select(Category.slug)
            .join(UserCategoryPreference, UserCategoryPreference.category_id == Category.id)
            .where(UserCategoryPreference.user_id == user.id)
        ).scalars()
    )
    roles = list(db.execute(select(UserRole.role).where(UserRole.user_id == user.id)).scalars())
    memberships = [
        {"organization_id": str(m.organization_id), "role": m.role}
        for m in db.execute(
            select(OrganizationMember).where(OrganizationMember.user_id == user.id)
        ).scalars()
    ]
    registrations = [
        {
            "occurrence_id": str(p.occurrence_id),
            "access": p.access,
            "status": p.status,
            "attendance_status": p.attendance_status,
            "created_at": _iso(p.created_at),
        }
        for p in db.execute(
            select(EventParticipant).where(EventParticipant.user_id == user.id)
        ).scalars()
    ]
    participations = [
        {
            "occurrence_id": str(p.occurrence_id),
            "is_matchable": p.is_matchable,
            "event_rating": p.event_rating,
            "created_at": _iso(p.created_at),
        }
        for p in db.execute(
            select(EventParticipant).where(EventParticipant.user_id == user.id)
        ).scalars()
    ]
    subscriptions = [
        {
            "plan": s.plan,
            "status": s.status,
            "current_period_end": _iso(s.current_period_end),
        }
        for s in db.execute(select(Subscription).where(Subscription.user_id == user.id)).scalars()
    ]
    orders = [
        {
            "id": str(o.id),
            "occurrence_id": str(o.occurrence_id),
            "amount_cents": o.amount_cents,
            "currency": o.currency,
            "status": o.status,
            "created_at": _iso(o.created_at),
        }
        for o in db.execute(select(EventOrder).where(EventOrder.user_id == user.id)).scalars()
    ]
    redemptions = [
        {
            "offer_id": str(x.offer_id),
            "rating": x.rating,
            "comment": x.comment,
            "redeemed_at": _iso(x.redeemed_at),
        }
        for x in db.execute(
            select(OfferRedemption).where(OfferRedemption.user_id == user.id)
        ).scalars()
    ]
    notifications = [
        {"type": n.type, "title": n.title, "created_at": _iso(n.created_at)}
        for n in db.execute(select(Notification).where(Notification.user_id == user.id)).scalars()
    ]

    return {
        "account": {
            "id": str(user.id),
            "email": user.email,
            "display_name": user.display_name,
            "phone": user.phone,
            "whatsapp": user.whatsapp,
            "telegram": user.telegram,
            "instagram": user.instagram,
            "bio": user.bio,
            "locale": user.locale,
            "city_id": str(user.city_id) if user.city_id else None,
            "status": user.status,
            "created_at": _iso(user.created_at),
        },
        "profile": None
        if profile is None
        else {
            "interests": profile.interests,
            "spoken_languages": profile.spoken_languages,
            "social_visibility": profile.social_visibility,
            "allow_contact_requests": profile.allow_contact_requests,
        },
        "notification_preferences": None
        if pref is None
        else {
            "email_enabled": pref.email_enabled,
            "whatsapp_enabled": pref.whatsapp_enabled,
            "push_enabled": pref.push_enabled,
            "in_app_enabled": pref.in_app_enabled,
        },
        "category_preferences": category_slugs,
        "roles": roles,
        "organization_memberships": memberships,
        "registrations": registrations,
        "participations": participations,
        "subscriptions": subscriptions,
        "orders": orders,
        "offer_redemptions": redemptions,
        "notifications": notifications,
        "beta_survey": next(
            (
                r.answers
                for r in db.query(BetaSurveyResponse).filter(BetaSurveyResponse.user_id == user.id)
            ),
            None,
        ),
    }


def anonymize_account(db: Session, user: User) -> None:
    """Immediately anonymize the account (RGPD erasure, ADR-015). Idempotent.

    The user row is kept as a scrubbed tombstone — it remains the anonymized link target for
    retained accounting records. PII-only owned data is scrubbed or deleted; amounts are kept.
    """
    if user.status == "anonymized":
        raise problem("account_already_anonymized")

    uid = user.id

    # 1) Scrub the user tombstone. Email stays unique + NOT NULL.
    user.email = f"anon+{uid}@deleted.local"
    user.display_name = _SCRUBBED_NAME
    user.phone = None
    user.whatsapp = None
    user.telegram = None
    user.instagram = None
    user.avatar_url = None
    user.bio = None
    user.status = "anonymized"
    user.deleted_at = datetime.now(UTC)

    # 2) Clear the profile's personal signals (kept row, emptied).
    profile = db.get(UserProfile, uid)
    if profile is not None:
        profile.interests = []
        profile.spoken_languages = []
        profile.arrival_situation = None
    # Beta questionnaire = personal, non-accounting data (ADR-090): erased outright.
    db.query(BetaSurveyResponse).filter(BetaSurveyResponse.user_id == uid).delete(
        synchronize_session=False
    )

    # 3) Delete personal, non-accounting data.
    notif_ids = list(
        db.execute(select(Notification.id).where(Notification.user_id == uid)).scalars()
    )
    if notif_ids:
        db.execute(
            delete(NotificationDelivery).where(NotificationDelivery.notification_id.in_(notif_ids))
        )
    db.execute(delete(Notification).where(Notification.user_id == uid))
    db.execute(delete(NotificationPreference).where(NotificationPreference.user_id == uid))
    db.execute(delete(UserCategoryPreference).where(UserCategoryPreference.user_id == uid))
    db.execute(delete(UserBlock).where(UserBlock.blocker_id == uid))

    # 4) Anonymize attendance rows (kept for capacity/history; PII stripped). One admission table.
    for part in db.execute(
        select(EventParticipant).where(EventParticipant.user_id == uid)
    ).scalars():
        part.display_name = _SCRUBBED_HOLDER
        part.email = None
    for order in db.execute(select(EventOrder).where(EventOrder.user_id == uid)).scalars():
        order.email = None
        order.holder_name = _SCRUBBED_HOLDER

    # 5) Retained as-is (link = user_id → tombstone): subscriptions, order amounts,
    #    promo_code_redemptions, user_reports (legitimate-interest moderation history). No mutation.

    db.flush()
