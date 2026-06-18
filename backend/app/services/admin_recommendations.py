"""Back-office recommendation curation (ADR-067). Admin triggers an affinity computation over the
city's members (reusing the M4 reco engine), reviews the scored matches, and sends the selected
ones via the notification layer (email now, WhatsApp later — channel-agnostic, ADR-020). Anti-spam
mirrors the weekly digest: a (user, event) pair pushed within the window is flagged/skipped."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.config import get_settings
from app.core.logging import get_logger
from app.models.event import Event, EventOccurrence
from app.models.notification import Notification
from app.models.user import User
from app.providers.vectors import VectorIndex
from app.services.recommendations import _user_signals, recommend

logger = get_logger("app.admin_recommendations")


def _as_current_user(u: User) -> CurrentUser:
    return CurrentUser(
        id=u.id,
        auth_user_id=u.auth_user_id,
        email=u.email,
        display_name=u.display_name,
        city_id=u.city_id,
        locale=u.locale,
    )


def _recently_recommended(
    db: Session,
    user_id: uuid.UUID,
    event_id: uuid.UUID,
    cutoff: datetime,
) -> bool:
    """True if this event was recommended to this user since `cutoff` (per-event anti-spam)."""
    row = db.execute(
        select(Notification.id).where(
            Notification.user_id == user_id,
            Notification.type == "event_recommendation",
            Notification.created_at > cutoff,
            Notification.payload["event_id"].astext == str(event_id),
        )
    ).first()
    return row is not None


def _next_start_at(db: Session, event_id: uuid.UUID, now: datetime) -> datetime | None:
    return db.execute(
        select(func.min(EventOccurrence.start_at)).where(
            EventOccurrence.event_id == event_id, EventOccurrence.start_at >= now
        )
    ).scalar_one_or_none()


def compute_recommendations(
    db: Session, index: VectorIndex, current_user: CurrentUser, per_user: int = 5
) -> list[dict]:
    """Per active member of the admin's city (with affinity signals), the top-`per_user` recommended
    events with scores — for back-office curation. Members with no signals/hits are omitted."""
    now = datetime.now(UTC)
    cutoff = now - timedelta(days=get_settings().recommendation_min_interval_days)
    members = list(
        db.execute(
            select(User).where(User.status == "active", User.city_id == current_user.city_id)
        ).scalars()
    )

    results: list[dict] = []
    for u in members:
        items = recommend(db, index, _as_current_user(u), limit=per_user)
        if not items:
            continue
        enriched: list[dict] = []
        for it in items:
            event = db.get(Event, it["event_id"])
            if event is None:
                continue
            enriched.append(
                {
                    "event_id": event.id,
                    "title": event.title,
                    "next_start_at": _next_start_at(db, event.id, now),
                    "score": it["score"],
                    "reason": it["reason"],
                    "already_sent": _recently_recommended(db, u.id, event.id, cutoff),
                }
            )
        if not enriched:
            continue
        slugs, interests = _user_signals(db, u.id)
        results.append(
            {
                "user_id": u.id,
                "display_name": u.display_name,
                "email": u.email,
                "categories": slugs,
                "interests": interests,
                "items": enriched,
            }
        )
    logger.info("admin_recommendations_computed", extra={"extra_fields": {"members": len(results)}})
    return results


def send_recommendations(
    db: Session,
    current_user: CurrentUser,
    pairs: list[tuple[uuid.UUID, uuid.UUID]],
    respect_antispam: bool = True,
) -> dict:
    """Send the admin-selected (user, event) recommendations via the notification layer (ADR-067).
    City-scoped; anti-spam skips a pair already pushed within the window. Returns sent + skipped."""
    from app.services.notifications import notify_recommendation

    now = datetime.now(UTC)
    cutoff = now - timedelta(days=get_settings().recommendation_min_interval_days)
    sent = 0
    skipped: list[dict] = []

    for user_id, event_id in pairs:
        user = db.get(User, user_id)
        event = db.get(Event, event_id)
        if user is None or event is None or user.city_id != current_user.city_id:
            skipped.append({"user_id": user_id, "event_id": event_id, "reason": "not_found"})
            continue
        if respect_antispam and _recently_recommended(db, user.id, event.id, cutoff):
            skipped.append(
                {"user_id": user_id, "event_id": event_id, "reason": "recently_sent"}
            )
            continue
        notify_recommendation(db, user, event.title, event_id=event.id)
        sent += 1

    logger.info(
        "admin_recommendations_sent",
        extra={"extra_fields": {"sent": sent, "skipped": len(skipped)}},
    )
    return {"sent": sent, "skipped": skipped}
