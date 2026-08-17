"""Admin moderation queue (ADR-024/079). Admin-only, not subscription-gated.

The queue used to be read-only — it listed a report and offered nothing to do about it. A
moderator can now close a report with an explicit outcome, and suspend or reinstate an account.
"""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.analytics import track
from app.core.authz import require_roles
from app.db.session import get_db
from app.schemas.participant import AdminReport, ResolveReportRequest, SuspendUserRequest
from app.services.moderation import list_reports, resolve_report, set_user_suspended

router = APIRouter(tags=["admin"])

_ADMIN = ("admin", "super_admin")


@router.get("/admin/reports", response_model=list[AdminReport])
def admin_reports(
    status: str | None = Query(default=None, description="open | reviewed; omit for both"),
    _: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> list[AdminReport]:
    return [AdminReport(**r) for r in list_reports(db, status=status)]


@router.post("/admin/reports/{report_id}/resolve", response_model=AdminReport)
def admin_resolve_report(
    report_id: uuid.UUID,
    body: ResolveReportRequest,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> AdminReport:
    """Close a report: `dismiss` files it, `warn` emails the member, `suspend` also locks them
    out. Warn and suspend always notify — a silent sanction is not a sanction (ADR-079)."""
    report = resolve_report(db, current_user, report_id, body.action, body.note)
    track("report_resolved", {"action": body.action})
    row = next(r for r in list_reports(db) if r["id"] == report.id)
    return AdminReport(**row)


@router.post("/admin/users/{user_id}/suspension", status_code=204)
def admin_set_suspension(
    user_id: uuid.UUID,
    body: SuspendUserRequest,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> None:
    """Suspend or reinstate an account outside any specific report (member sheet)."""
    set_user_suspended(db, current_user, user_id, suspended=body.suspended)
    track("user_suspension_changed", {"suspended": body.suspended})
