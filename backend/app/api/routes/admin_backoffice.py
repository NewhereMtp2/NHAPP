"""Admin back-office: read-only pilotage surface (ADR-055).

KPI dashboard, members, audit log, advanced payments (revenue per event + subscriptions per user),
and matching observability (funnel per event + member matches). Everything is read-only and
city-scoped (super_admin sees all). Isolated router — deleting this file + the router include +
the frontend tab reverts the whole back-office.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.analytics import track
from app.core.authz import require_roles
from app.db.session import get_db
from app.schemas.activity import ActivityItem
from app.schemas.admin_backoffice import (
    AdminAuditRow,
    AdminMetrics,
    AdminUserRow,
    EventRevenueRow,
    MemberMatchRow,
    OccurrenceMatchStats,
    PaymentSummary,
    SubscriptionRow,
)
from app.services import activity, admin_matching, admin_metrics, admin_payments

router = APIRouter(tags=["admin-backoffice"])

_ADMIN = ("admin", "super_admin")


@router.get("/admin/dashboard", response_model=AdminMetrics)
def dashboard(
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> AdminMetrics:
    track("admin_backoffice_viewed", {"view": "dashboard"})
    return admin_metrics.dashboard_metrics(db, current_user)


@router.get("/admin/users", response_model=list[AdminUserRow])
def members(
    q: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> list[AdminUserRow]:
    return admin_metrics.list_members(db, current_user, q=q, limit=limit)


@router.get("/admin/audit-logs", response_model=list[AdminAuditRow])
def audit_logs(
    action: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> list[AdminAuditRow]:
    return admin_metrics.list_audit_logs(db, current_user, action=action, limit=limit)


@router.get("/admin/activity", response_model=list[ActivityItem])
def activity_feed(
    types: str | None = Query(default=None, description="CSV of activity types to keep"),
    limit: int = Query(default=50, ge=1, le=200),
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> list[ActivityItem]:
    """Coarse business-activity feed for admins (ADR-068), derived on read + city-scoped."""
    track("admin_backoffice_viewed", {"view": "activity"})
    type_set = {t for t in types.split(",") if t} if types else None
    return activity.recent_activity(db, current_user, limit=limit, types=type_set)


@router.get("/admin/payments/summary", response_model=PaymentSummary)
def payments_summary(
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> PaymentSummary:
    return admin_payments.payment_summary(db, current_user)


@router.get("/admin/payments/events", response_model=list[EventRevenueRow])
def payments_events(
    limit: int = Query(default=50, ge=1, le=200),
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> list[EventRevenueRow]:
    return admin_payments.event_revenue(db, current_user, limit=limit)


@router.get("/admin/payments/subscriptions", response_model=list[SubscriptionRow])
def payments_subscriptions(
    plan: str | None = Query(default=None),
    status: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> list[SubscriptionRow]:
    return admin_payments.list_subscriptions(
        db, current_user, plan=plan, status=status, limit=limit
    )


@router.get("/admin/matching/occurrences", response_model=list[OccurrenceMatchStats])
def matching_occurrences(
    limit: int = Query(default=50, ge=1, le=200),
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> list[OccurrenceMatchStats]:
    return admin_matching.occurrence_match_stats(db, current_user, limit=limit)


@router.get("/admin/matching/matches", response_model=list[MemberMatchRow])
def matching_matches(
    type: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> list[MemberMatchRow]:
    return admin_matching.member_matches(db, current_user, type_filter=type, limit=limit)
