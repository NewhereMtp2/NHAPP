"""Account self-service endpoints: RGPD data export + deletion (ADR-015/053).

Exempt from the subscription gate (account management, ADR-016). Deletion is immediate
anonymization; the business logic lives in `app/services/account.py`.
"""

from __future__ import annotations

import uuid
from typing import Any

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, get_current_user
from app.core.analytics import track
from app.core.logging import get_logger
from app.db.session import get_db
from app.models.user import User
from app.schemas.auth import PurchaseLinkConfirm, PurchaseLinkRequest, PurchaseLinkResult
from app.schemas.beta import BetaSurveyIn, BetaSurveyOut
from app.schemas.billing import SubscriptionStatusResponse
from app.services.account import anonymize_account, export_account
from app.services.beta import get_survey, save_survey
from app.services.subscriptions import (
    cancel_subscription,
    get_active_subscription,
    get_latest_subscription,
    resume_subscription,
)

router = APIRouter(tags=["account"])
logger = get_logger("app.account")


def _subscription_status(db: Session, user_id: uuid.UUID) -> SubscriptionStatusResponse:
    sub = get_latest_subscription(db, user_id)
    if sub is None:
        return SubscriptionStatusResponse(status="none", is_active=False)
    is_active = get_active_subscription(db, user_id) is not None
    return SubscriptionStatusResponse(
        status=sub.status,
        is_active=is_active,
        tier="premium" if is_active else "free",
        plan=sub.plan,
        current_period_end=sub.current_period_end,
        cancel_at_period_end=sub.cancel_at_period_end,
        canceled_at=sub.canceled_at,
    )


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


@router.get("/account/subscription", response_model=SubscriptionStatusResponse)
def my_subscription(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SubscriptionStatusResponse:
    """Current subscription status for the account view (plan, period end, cancellation state)."""
    return _subscription_status(db, current_user.id)


@router.post("/account/cancel-subscription", response_model=SubscriptionStatusResponse)
def cancel_my_subscription(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SubscriptionStatusResponse:
    """Cancel at period end (ADR-059): keep access until the paid period ends, then no renewal.

    Idempotent; `no_active_subscription` (409) if there is nothing to cancel.
    """
    sub = cancel_subscription(db, current_user.id)
    logger.info("subscription_canceled", extra={"extra_fields": {"user_id": str(current_user.id)}})
    track("subscription_canceled", {"plan": sub.plan})
    return _subscription_status(db, current_user.id)


@router.post("/account/resume-subscription", response_model=SubscriptionStatusResponse)
def resume_my_subscription(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SubscriptionStatusResponse:
    """Undo a scheduled cancellation while the paid period is still running (ADR-081).

    Without this, changing your mind meant subscribing again — a second Stripe subscription
    on top of the first, and two charges. Idempotent; `no_active_subscription` (409) if there
    is nothing running."""
    sub = resume_subscription(db, current_user.id)
    logger.info("subscription_resumed", extra={"extra_fields": {"user_id": str(current_user.id)}})
    track("subscription_resumed", {"plan": sub.plan})
    return _subscription_status(db, current_user.id)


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


# ---- Beta intake questionnaire (ADR-090) -----------------------------------------------------


@router.put("/account/beta-survey", response_model=BetaSurveyOut)
def put_beta_survey(
    body: BetaSurveyIn,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BetaSurveyOut:
    """Store the questionnaire the tester filled before creating their account (ADR-090)."""
    user = db.get(User, current_user.id)
    assert user is not None
    row = save_survey(db, user, body.answers)
    track("beta_survey_submitted", {"user_id": str(user.id)})
    return BetaSurveyOut(answers=row.answers, updated_at=row.updated_at)


@router.get("/account/beta-survey", response_model=BetaSurveyOut | None)
def get_beta_survey(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BetaSurveyOut | None:
    row = get_survey(db, current_user.id)
    return BetaSurveyOut(answers=row.answers, updated_at=row.updated_at) if row else None


@router.post("/account/purchase-link/request", status_code=204)
def request_purchase_link(
    body: PurchaseLinkRequest,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    """« Je ne trouve pas mon billet » (ADR-092): mail a 6-digit code to the purchase email."""
    from app.services.purchase_linking import request_code

    request_code(db, db.get(User, current_user.id), str(body.email))


@router.post("/account/purchase-link/confirm", response_model=PurchaseLinkResult)
def confirm_purchase_link(
    body: PurchaseLinkConfirm,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PurchaseLinkResult:
    """Check the code, then attach that email's guest purchases to this account (ADR-092)."""
    from app.services.purchase_linking import confirm_code

    linked = confirm_code(db, db.get(User, current_user.id), str(body.email), body.code)
    return PurchaseLinkResult(linked=linked)
