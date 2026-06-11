"""Account self-service endpoints: RGPD data export + deletion (ADR-015/053).

Exempt from the subscription gate (account management, ADR-016). Deletion is immediate
anonymization; the business logic lives in `app/services/account.py`.
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, get_current_user
from app.core.analytics import track
from app.core.logging import get_logger
from app.db.session import get_db
from app.models.user import User
from app.services.account import anonymize_account, export_account

router = APIRouter(tags=["account"])
logger = get_logger("app.account")


@router.get("/account/export")
def export_my_data(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Return a full JSON dump of everything the account owns (RGPD right of access, ADR-015)."""
    user = db.get(User, current_user.id)
    assert user is not None  # get_current_user guarantees an active row
    track("account_exported", {"user_id": str(user.id)})
    return export_account(db, user)


@router.post("/account/delete")
def delete_my_account(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    """Immediately anonymize the account (RGPD erasure, ADR-015). Irreversible."""
    user = db.get(User, current_user.id)
    assert user is not None
    anonymize_account(db, user)
    logger.info("account_deleted", extra={"extra_fields": {"user_id": str(user.id)}})
    track("account_deleted", {"user_id": str(user.id)})
    return {"status": "anonymized"}
