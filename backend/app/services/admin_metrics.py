"""Admin back-office: KPI dashboard, members, audit log (ADR-055).

Read-only aggregations computed on the fly from Postgres, bounded to the admin's accessible
cities (super_admin = all). Platform-ops counters (ingestion/moderation/notifications) are global.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, _aggregate_roles
from app.models.audit import AdminAuditLog
from app.models.city import City
from app.models.event import Event, EventOccurrence
from app.models.match import Match, MatchIntent
from app.models.moderation import UserReport
from app.models.notification import Notification
from app.models.offer import Offer, OfferRedemption
from app.models.payment import EventOrder
from app.models.registration import EventRegistration
from app.models.source import ScrapedEvent
from app.models.subscription import Subscription
from app.models.user import User
from app.schemas.admin_backoffice import AdminAuditRow, AdminMetrics, AdminUserRow
from app.services.capacity import is_sold_out


def scoped_city_ids(user: CurrentUser) -> set[uuid.UUID] | None:
    """None = all cities (no restriction). A set = restrict to it (empty set ⇒ matches nothing)."""
    if user.can_access_all_cities:
        return None
    return user.allowed_city_ids


def _restrict(stmt: Select, city_col: Any, cids: set[uuid.UUID] | None) -> Select:
    return stmt if cids is None else stmt.where(city_col.in_(cids))


def _count(db: Session, stmt: Select) -> int:
    return int(db.scalar(select(func.count()).select_from(stmt.subquery())) or 0)


def dashboard_metrics(db: Session, user: CurrentUser) -> AdminMetrics:
    cids = scoped_city_ids(user)
    now = datetime.now(UTC)
    since = now - timedelta(days=30)

    # --- Members & subscriptions (scoped by users.city_id) ---
    members = _restrict(select(User.id).where(User.status == "active"), User.city_id, cids)
    members_total = _count(db, members)
    members_with_city = _count(db, members.where(User.city_id.isnot(None)))
    members_new_30d = _count(db, members.where(User.created_at >= since))

    subs = _restrict(
        select(Subscription.id)
        .join(User, User.id == Subscription.user_id)
        .where(Subscription.status == "active"),
        User.city_id,
        cids,
    )
    subs_active = _count(db, subs)
    subs_monthly = _count(db, subs.where(Subscription.plan == "monthly"))
    subs_semiannual = _count(db, subs.where(Subscription.plan == "semiannual"))

    # --- Ticket revenue (real cents) ---
    def revenue(extra_since: datetime | None) -> int:
        q = (
            select(func.coalesce(func.sum(EventOrder.amount_cents), 0))
            .select_from(EventOrder)
            .join(EventOccurrence, EventOccurrence.id == EventOrder.occurrence_id)
            .join(Event, Event.id == EventOccurrence.event_id)
            .where(EventOrder.status == "paid")
        )
        q = _restrict(q, Event.city_id, cids)
        if extra_since is not None:
            q = q.where(EventOrder.created_at >= extra_since)
        return int(db.scalar(q) or 0)

    # --- Events (join Event for city scope) ---
    events_published = _count(
        db, _restrict(select(Event.id).where(Event.status == "published"), Event.city_id, cids)
    )
    occ_base = select(EventOccurrence.id).join(Event, Event.id == EventOccurrence.event_id)
    occurrences_upcoming = _count(
        db,
        _restrict(
            occ_base.where(EventOccurrence.start_at >= now, EventOccurrence.status == "scheduled"),
            Event.city_id,
            cids,
        ),
    )
    reg_base = (
        select(EventRegistration.id)
        .join(EventOccurrence, EventOccurrence.id == EventRegistration.occurrence_id)
        .join(Event, Event.id == EventOccurrence.event_id)
    )
    registrations_total = _count(
        db, _restrict(reg_base.where(EventRegistration.status == "registered"), Event.city_id, cids)
    )
    attended_total = _count(
        db,
        _restrict(
            reg_base.where(EventRegistration.attendance_status == "attended"), Event.city_id, cids
        ),
    )
    # Sold-out is capacity logic → compute in Python over scoped scheduled occurrences w/ capacity.
    scoped_occs = list(
        db.execute(
            _restrict(
                select(EventOccurrence)
                .join(Event, Event.id == EventOccurrence.event_id)
                .where(
                    EventOccurrence.status == "scheduled",
                    EventOccurrence.capacity.isnot(None),
                ),
                Event.city_id,
                cids,
            )
        ).scalars()
    )
    occurrences_sold_out = sum(1 for occ in scoped_occs if is_sold_out(db, occ))

    # --- Offers ---
    offers_published = _count(
        db, _restrict(select(Offer.id).where(Offer.status == "published"), Offer.city_id, cids)
    )
    redemptions = select(OfferRedemption.id).join(Offer, Offer.id == OfferRedemption.offer_id)
    offer_redemptions_total = _count(db, _restrict(redemptions, Offer.city_id, cids))

    # --- Matching (occurrence → event for city scope) ---
    intents = (
        select(MatchIntent.id)
        .join(EventOccurrence, EventOccurrence.id == MatchIntent.occurrence_id)
        .join(Event, Event.id == EventOccurrence.event_id)
    )
    matches = (
        select(Match.id)
        .join(EventOccurrence, EventOccurrence.id == Match.occurrence_id)
        .join(Event, Event.id == EventOccurrence.event_id)
    )
    match_intents_total = _count(db, _restrict(intents, Event.city_id, cids))
    matches_total = _count(db, _restrict(matches, Event.city_id, cids))

    # --- Platform ops (global, not city-scoped) ---
    ingestion_pending = _count(
        db, select(ScrapedEvent.id).where(ScrapedEvent.review_status == "pending")
    )
    ingestion_duplicates = _count(
        db, select(ScrapedEvent.id).where(ScrapedEvent.duplicate_status == "duplicate_suggested")
    )
    reports_open = _count(db, select(UserReport.id).where(UserReport.status == "open"))
    notifications_sent_30d = _count(
        db,
        select(Notification.id).where(
            Notification.status == "sent", Notification.created_at >= since
        ),
    )
    notifications_failed_30d = _count(
        db,
        select(Notification.id).where(
            Notification.status == "failed", Notification.created_at >= since
        ),
    )

    return AdminMetrics(
        members_total=members_total,
        members_with_city=members_with_city,
        members_new_30d=members_new_30d,
        subs_active=subs_active,
        subs_active_monthly=subs_monthly,
        subs_active_semiannual=subs_semiannual,
        ticket_revenue_cents_total=revenue(None),
        ticket_revenue_cents_30d=revenue(since),
        events_published=events_published,
        occurrences_upcoming=occurrences_upcoming,
        registrations_total=registrations_total,
        attended_total=attended_total,
        occurrences_sold_out=occurrences_sold_out,
        offers_published=offers_published,
        offer_redemptions_total=offer_redemptions_total,
        match_intents_total=match_intents_total,
        matches_total=matches_total,
        ingestion_pending=ingestion_pending,
        ingestion_duplicates=ingestion_duplicates,
        reports_open=reports_open,
        notifications_sent_30d=notifications_sent_30d,
        notifications_failed_30d=notifications_failed_30d,
    )


def list_members(
    db: Session, user: CurrentUser, *, q: str | None = None, limit: int = 50
) -> list[AdminUserRow]:
    cids = scoped_city_ids(user)
    stmt = select(User).where(User.status == "active")
    stmt = _restrict(stmt, User.city_id, cids)
    if q:
        stmt = stmt.where(User.email.ilike(f"%{q.strip()}%"))
    stmt = stmt.order_by(User.created_at.desc()).limit(limit)
    members = list(db.execute(stmt).scalars())

    rows: list[AdminUserRow] = []
    for m in members:
        sub = db.execute(
            select(Subscription)
            .where(Subscription.user_id == m.id)
            .order_by(Subscription.created_at.desc())
            .limit(1)
        ).scalar_one_or_none()
        reg_count = _count(
            db, select(EventRegistration.id).where(EventRegistration.user_id == m.id)
        )
        roles, _, _ = _aggregate_roles(db, m)
        city_name = db.scalar(select(City.name).where(City.id == m.city_id)) if m.city_id else None
        rows.append(
            AdminUserRow(
                id=m.id,
                email=m.email,
                display_name=m.display_name,
                city_id=m.city_id,
                city_name=city_name,
                plan=sub.plan if sub else None,
                subscription_status=sub.status if sub else None,
                registrations_count=reg_count,
                roles=sorted(roles),
            )
        )
    return rows


def _audit_summary(action: str, meta: dict) -> str:
    if action == "cancel_occurrence":
        return (
            f"{len(meta.get('refunds', []))} remboursement(s), {meta.get('notified', 0)} notifié(s)"
        )
    return (
        ", ".join(f"{k}={v}" for k, v in meta.items() if not isinstance(v, list | dict)) or action
    )


def list_audit_logs(
    db: Session, user: CurrentUser, *, action: str | None = None, limit: int = 50
) -> list[AdminAuditRow]:
    stmt = select(AdminAuditLog).order_by(AdminAuditLog.created_at.desc()).limit(limit)
    if action:
        stmt = stmt.where(AdminAuditLog.action == action)
    rows: list[AdminAuditRow] = []
    for log in db.execute(stmt).scalars():
        email = db.scalar(select(User.email).where(User.id == log.admin_user_id))
        rows.append(
            AdminAuditRow(
                id=log.id,
                admin_email=email,
                action=log.action,
                entity_type=log.entity_type,
                entity_id=log.entity_id,
                summary=_audit_summary(log.action, log.meta or {}),
                created_at=log.created_at,
            )
        )
    return rows
