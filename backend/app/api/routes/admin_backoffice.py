"""Admin back-office: read-only pilotage surface (ADR-055).

KPI dashboard, members, audit log, advanced payments (revenue per event + subscriptions per user),
and matching observability (funnel per event + member matches). Everything is read-only and
city-scoped (super_admin sees all). Isolated router — deleting this file + the router include +
the frontend tab reverts the whole back-office.
"""

from __future__ import annotations

import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.analytics import track
from app.core.authz import assert_same_city, require_roles
from app.core.errors import problem
from app.core.logging import get_logger
from app.db.session import get_db
from app.models.user import User
from app.schemas.activity import ActivityItem
from app.schemas.admin_backoffice import (
    AdminAuditRow,
    AdminMemberDetail,
    AdminMetrics,
    AdminUserRow,
    EventRevenueRow,
    MemberMatchRow,
    OccurrenceMatchStats,
    PaymentSummary,
    RevenueBreakdownRow,
    SubscriptionRow,
)
from app.schemas.beta import AdminBetaSurveyRow
from app.services import activity, admin_matching, admin_metrics, admin_payments
from app.services.account import anonymize_account
from app.services.audit import record_audit

logger = get_logger("app.admin")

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


@router.get("/admin/users/{member_id}", response_model=AdminMemberDetail)
def member_sheet(
    member_id: uuid.UUID,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> AdminMemberDetail:
    """One account, whole: profile, subscriptions, attendance, matches, reports (ADR-080).
    Read-only — the actions live on their own endpoints (suspension, deletion)."""
    track("admin_backoffice_viewed", {"view": "member"})
    return admin_metrics.member_detail(db, current_user, member_id)


@router.delete("/admin/users/{member_id}")
def delete_member(
    member_id: uuid.UUID,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    """Delete a member on their behalf — same immediate anonymization as a self-service RGPD
    erasure (ADR-015): a scrubbed tombstone, accounting records retained under an anonymized
    link. Irreversible, and audited. To merely cut access, suspend instead (ADR-079)."""
    user = db.get(User, member_id)
    if user is None:
        raise problem("user_not_found")
    assert_same_city(current_user, user.city_id)
    if user.id == current_user.id:
        raise problem("forbidden", "Delete your own account from your profile.")
    anonymize_account(db, user)
    record_audit(
        db,
        admin_user_id=current_user.id,
        action="member_deleted",
        entity_type="user",
        entity_id=member_id,
    )
    logger.info("member_deleted_by_admin", extra={"extra_fields": {"user_id": str(member_id)}})
    track("account_deleted", {"by": "admin"})
    return {"status": "anonymized"}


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


@router.get("/admin/payments/breakdown", response_model=list[RevenueBreakdownRow])
def payments_breakdown(
    by: str = Query(default="category", pattern="^(category|partner|month)$"),
    since: datetime | None = Query(default=None),
    until: datetime | None = Query(default=None),
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> list[RevenueBreakdownRow]:
    """Ticket revenue by category / partner / month, over an optional period (ADR-087)."""
    return admin_payments.revenue_breakdown(db, current_user, by=by, since=since, until=until)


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


@router.get("/admin/beta-surveys", response_model=list[AdminBetaSurveyRow])
def admin_beta_surveys(
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> list[AdminBetaSurveyRow]:
    """Beta intake answers, newest first, to read feedback against each tester's profile."""
    from app.services.beta import list_surveys

    return [
        AdminBetaSurveyRow(
            user_id=u.id,
            display_name=u.display_name,
            email=u.email,
            locale=u.locale,
            answers=r.answers,
            created_at=r.created_at,
        )
        for r, u in list_surveys(db, current_user)
    ]
