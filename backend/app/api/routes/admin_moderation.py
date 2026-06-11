"""Admin moderation queue (ADR-024). Admin-only, not subscription-gated."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.authz import require_roles
from app.db.session import get_db
from app.schemas.participant import AdminReport
from app.services.moderation import list_reports

router = APIRouter(tags=["admin"])

_ADMIN = ("admin", "super_admin")


@router.get("/admin/reports", response_model=list[AdminReport])
def admin_reports(
    _: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> list[AdminReport]:
    return [AdminReport(**r) for r in list_reports(db)]
