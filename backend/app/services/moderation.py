"""Block & report between accounts, and the admin moderation queue (ADR-024).

Actions are taken on a *participant* (occurrence-scoped) but stored by `user_id` — the participant's
user id is resolved server-side and never exposed. Blocks hide both directions from match lists.
"""

from __future__ import annotations

import uuid

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.errors import problem
from app.core.logging import get_logger
from app.models.moderation import UserBlock, UserReport
from app.models.participant import EventParticipant
from app.models.user import User

logger = get_logger("app.moderation")


def _resolve_target_user(
    db: Session, occurrence_id: uuid.UUID, participant_id: uuid.UUID, current_user: CurrentUser
) -> uuid.UUID:
    p = db.get(EventParticipant, participant_id)
    if p is None or p.occurrence_id != occurrence_id:
        raise problem("invalid_match_target")
    if p.user_id is None:
        raise problem("cannot_moderate_anonymous")
    if p.user_id == current_user.id:
        raise problem("invalid_match_target", "You cannot moderate yourself.")
    return p.user_id


def blocked_user_ids(db: Session, user_id: uuid.UUID) -> set[uuid.UUID]:
    """Users blocked by `user_id` or blocking `user_id` (the block is symmetric for visibility)."""
    rows = db.execute(
        select(UserBlock.blocker_id, UserBlock.blocked_id).where(
            or_(UserBlock.blocker_id == user_id, UserBlock.blocked_id == user_id)
        )
    ).all()
    return {blocked if blocker == user_id else blocker for blocker, blocked in rows}


def block_participant(
    db: Session, current_user: CurrentUser, occurrence_id: uuid.UUID, participant_id: uuid.UUID
) -> None:
    target = _resolve_target_user(db, occurrence_id, participant_id, current_user)
    exists = db.execute(
        select(UserBlock.id).where(
            UserBlock.blocker_id == current_user.id, UserBlock.blocked_id == target
        )
    ).first()
    if exists is None:
        db.add(UserBlock(blocker_id=current_user.id, blocked_id=target))
        db.flush()
    logger.info(
        "user_blocked",
        extra={"extra_fields": {"blocker_id": str(current_user.id), "blocked_id": str(target)}},
    )


def report_participant(
    db: Session,
    current_user: CurrentUser,
    occurrence_id: uuid.UUID,
    participant_id: uuid.UUID,
    reason: str,
    details: str | None = None,
) -> UserReport:
    target = _resolve_target_user(db, occurrence_id, participant_id, current_user)
    report = UserReport(
        reporter_id=current_user.id,
        reported_user_id=target,
        reason=reason,
        details=details,
        status="open",
    )
    db.add(report)
    db.flush()
    logger.info(
        "user_reported",
        extra={
            "extra_fields": {
                "report_id": str(report.id),
                "reporter_id": str(current_user.id),
                "reported_user_id": str(target),
                "reason": reason,
            }
        },
    )
    return report


def list_reports(db: Session) -> list[dict]:
    """Open reports for the admin moderation queue, newest first."""
    reporter = User.__table__.alias("reporter")
    reported = User.__table__.alias("reported")
    rows = db.execute(
        select(
            UserReport.id,
            reporter.c.email,
            reported.c.email,
            UserReport.reason,
            UserReport.details,
            UserReport.status,
            UserReport.created_at,
        )
        .join(reporter, reporter.c.id == UserReport.reporter_id)
        .join(reported, reported.c.id == UserReport.reported_user_id)
        .order_by(UserReport.created_at.desc())
    ).all()
    return [
        {
            "id": rid,
            "reporter_email": rep_email,
            "reported_email": rep_user_email,
            "reason": reason,
            "details": details,
            "status": status,
            "created_at": created_at,
        }
        for rid, rep_email, rep_user_email, reason, details, status, created_at in rows
    ]
