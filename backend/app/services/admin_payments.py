"""Admin back-office: advanced payments — revenue per event + subscriptions per user (ADR-055).

Read-only, city-scoped (events via event.city_id, subscriptions via users.city_id). Ticket figures
are real cents; refunds reflect occurrence cancellation (tickets flipped to 'refunded')."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import String, case, func, select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.errors import problem
from app.models.category import Category
from app.models.event import Event, EventCategory, EventOccurrence
from app.models.organization import Partner
from app.models.payment import EventOrder
from app.models.promo import PromoCode, PromoCodeRedemption
from app.models.subscription import Subscription
from app.models.user import User
from app.schemas.admin_backoffice import (
    EventRevenueRow,
    PaymentSummary,
    RevenueBreakdownRow,
    SubPlanStatusCount,
    SubscriptionRow,
)
from app.services.admin_metrics import _restrict, scoped_city_ids
from app.services.subscriptions import effective_status


def _refunded_cents_for(db: Session, occurrence_id=None, cids=None) -> int:
    """Sum of refunded-order amounts (occurrence cancellation)."""
    q = (
        select(func.coalesce(func.sum(EventOrder.amount_cents), 0))
        .select_from(EventOrder)
        .join(EventOccurrence, EventOccurrence.id == EventOrder.occurrence_id)
        .join(Event, Event.id == EventOccurrence.event_id)
        .where(EventOrder.status == "refunded")
    )
    if occurrence_id is not None:
        q = q.where(EventOrder.occurrence_id == occurrence_id)
    q = _restrict(q, Event.city_id, cids)
    return int(db.scalar(q) or 0)


def payment_summary(db: Session, user: CurrentUser) -> PaymentSummary:
    cids = scoped_city_ids(user)
    since = datetime.now(UTC) - timedelta(days=30)

    def gross(extra_since: datetime | None) -> tuple[int, int]:
        q = (
            select(func.count(), func.coalesce(func.sum(EventOrder.amount_cents), 0))
            .select_from(EventOrder)
            .join(EventOccurrence, EventOccurrence.id == EventOrder.occurrence_id)
            .join(Event, Event.id == EventOccurrence.event_id)
            # Gross = everything ever charged (a later refund is netted out separately).
            .where(EventOrder.status.in_(("paid", "refunded")))
        )
        q = _restrict(q, Event.city_id, cids)
        if extra_since is not None:
            q = q.where(EventOrder.created_at >= extra_since)
        row = db.execute(q).one()
        return int(row[0] or 0), int(row[1] or 0)

    orders_paid, gross_cents = gross(None)
    _, gross_30d = gross(since)
    refunded_cents = _refunded_cents_for(db, cids=cids)

    sub_rows = db.execute(
        _restrict(
            select(Subscription.plan, Subscription.status, func.count())
            .join(User, User.id == Subscription.user_id)
            .group_by(Subscription.plan, Subscription.status),
            User.city_id,
            cids,
        )
    ).all()
    subscriptions = [
        SubPlanStatusCount(plan=plan, status=status, count=int(count))
        for plan, status, count in sub_rows
    ]
    return PaymentSummary(
        orders_paid=orders_paid,
        gross_cents=gross_cents,
        refunded_cents=refunded_cents,
        net_cents=gross_cents - refunded_cents,
        gross_cents_30d=gross_30d,
        subscriptions=subscriptions,
    )


def event_revenue(db: Session, user: CurrentUser, *, limit: int = 50) -> list[EventRevenueRow]:
    cids = scoped_city_ids(user)
    # Occurrences that have at least one order, scoped, newest first.
    occ_ids = list(
        db.execute(
            _restrict(
                select(EventOrder.occurrence_id)
                .join(EventOccurrence, EventOccurrence.id == EventOrder.occurrence_id)
                .join(Event, Event.id == EventOccurrence.event_id),
                Event.city_id,
                cids,
            ).distinct()
        ).scalars()
    )
    rows: list[EventRevenueRow] = []
    for occ_id in occ_ids:
        occ = db.get(EventOccurrence, occ_id)
        event = db.get(Event, occ.event_id) if occ else None
        if occ is None or event is None:
            continue
        orders_paid, gross_cents = db.execute(
            select(func.count(), func.coalesce(func.sum(EventOrder.amount_cents), 0)).where(
                EventOrder.occurrence_id == occ_id,
                EventOrder.status.in_(("paid", "refunded")),  # gross = ever charged
            )
        ).one()
        tickets_paid = int(
            db.scalar(
                select(func.count()).where(
                    EventOrder.occurrence_id == occ_id, EventOrder.status == "paid"
                )
            )
            or 0
        )
        tickets_refunded = int(
            db.scalar(
                select(func.count()).where(
                    EventOrder.occurrence_id == occ_id, EventOrder.status == "refunded"
                )
            )
            or 0
        )
        refunded_cents = _refunded_cents_for(db, occurrence_id=occ_id, cids=cids)
        currency = (
            db.scalar(
                select(EventOrder.currency).where(EventOrder.occurrence_id == occ_id).limit(1)
            )
            or "eur"
        )
        rows.append(
            EventRevenueRow(
                occurrence_id=occ_id,
                event_title=event.title,
                start_at=occ.start_at,
                orders_paid=int(orders_paid or 0),
                tickets_paid=tickets_paid,
                tickets_refunded=tickets_refunded,
                gross_cents=int(gross_cents or 0),
                refunded_cents=refunded_cents,
                net_cents=int(gross_cents or 0) - refunded_cents,
                currency=currency,
            )
        )
    rows.sort(key=lambda r: r.start_at, reverse=True)
    return rows[:limit]


BREAKDOWN_DIMENSIONS = ("category", "partner", "month")


def revenue_breakdown(
    db: Session,
    user: CurrentUser,
    *,
    by: str = "category",
    since: datetime | None = None,
    until: datetime | None = None,
) -> list[RevenueBreakdownRow]:
    """Ticket revenue grouped by category, partner or month (ADR-087).

    One grouped query rather than a per-row loop: the answer "which kind of event actually makes
    money" is only useful if it covers everything, and the per-occurrence list already exists for
    the detail. Gross counts anything ever charged; a later refund is netted out, never erased —
    an event that sold and then refunded is a different fact from an event that never sold.
    """
    if by not in BREAKDOWN_DIMENSIONS:
        raise problem("validation_error", f"by must be one of {', '.join(BREAKDOWN_DIMENSIONS)}.")
    cids = scoped_city_ids(user)

    refunded = func.coalesce(
        func.sum(case((EventOrder.status == "refunded", EventOrder.amount_cents), else_=0)), 0
    )
    gross = func.coalesce(func.sum(EventOrder.amount_cents), 0)
    paid_orders = func.count().filter(EventOrder.status == "paid")

    if by == "category":
        # The primary category only: an event carries several, and counting its revenue once per
        # category would make the totals add up to more than what was charged.
        key_col: Any = Category.slug
        label_col: Any = Category.label
    elif by == "partner":
        key_col = func.coalesce(func.cast(Partner.id, String), "newhere")
        label_col = func.coalesce(Partner.name, "NewHere")
    else:  # month
        key_col = func.to_char(func.date_trunc("month", EventOrder.created_at), "YYYY-MM")
        label_col = key_col

    q = (
        select(key_col, label_col, paid_orders, gross, refunded)
        .select_from(EventOrder)
        .join(EventOccurrence, EventOccurrence.id == EventOrder.occurrence_id)
        .join(Event, Event.id == EventOccurrence.event_id)
        .where(EventOrder.status.in_(("paid", "refunded")))
        .group_by(key_col, label_col)
    )
    if by == "category":
        q = q.join(
            EventCategory,
            (EventCategory.event_id == Event.id) & (EventCategory.is_primary.is_(True)),
        ).join(Category, Category.id == EventCategory.category_id)
    elif by == "partner":
        q = q.outerjoin(Partner, Partner.id == Event.partner_id)
    q = _restrict(q, Event.city_id, cids)
    if since is not None:
        q = q.where(EventOrder.created_at >= since)
    if until is not None:
        q = q.where(EventOrder.created_at < until)

    rows = [
        RevenueBreakdownRow(
            key=str(key),
            label=str(label),
            orders_paid=int(orders or 0),
            gross_cents=int(g or 0),
            refunded_cents=int(r or 0),
            net_cents=int(g or 0) - int(r or 0),
        )
        for key, label, orders, g, r in db.execute(q).all()
    ]
    # Months read chronologically; everything else is a ranking, so biggest first.
    rows.sort(key=(lambda r: r.key) if by == "month" else (lambda r: -r.net_cents))
    return rows


def list_subscriptions(
    db: Session,
    user: CurrentUser,
    *,
    plan: str | None = None,
    status: str | None = None,
    limit: int = 50,
) -> list[SubscriptionRow]:
    cids = scoped_city_ids(user)
    stmt = (
        select(Subscription, User.email)
        .join(User, User.id == Subscription.user_id)
        .order_by(Subscription.created_at.desc())
        .limit(limit)
    )
    stmt = _restrict(stmt, User.city_id, cids)
    if plan:
        stmt = stmt.where(Subscription.plan == plan)
    if status:
        stmt = stmt.where(Subscription.status == status)

    rows: list[SubscriptionRow] = []
    for sub, email in db.execute(stmt).all():
        promo_code = db.scalar(
            select(PromoCode.code)
            .join(PromoCodeRedemption, PromoCodeRedemption.promo_code_id == PromoCode.id)
            .where(PromoCodeRedemption.subscription_id == sub.id)
            .limit(1)
        )
        rows.append(
            SubscriptionRow(
                user_id=sub.user_id,
                email=email,
                # Effective, not stored: a row still marked `active` with a period end in the
                # past reads `expired`, and one scheduled to end reads `cancelling` (ADR-081).
                status=effective_status(sub),
                stored_status=sub.status,
                plan=sub.plan,
                current_period_end=sub.current_period_end,
                cancel_at_period_end=bool(sub.cancel_at_period_end),
                promo_code=promo_code,
            )
        )
    return rows
