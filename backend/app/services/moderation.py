"""Block & report between accounts, and the admin moderation queue (ADR-024).

Actions are taken on a *participant* (occurrence-scoped) but stored by `user_id` — the participant's
user id is resolved server-side and never exposed. Blocks hide both directions from match lists.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.errors import problem
from app.core.logging import get_logger
from app.models.moderation import REPORT_ACTIONS, UserBlock, UserReport
from app.models.participant import EventParticipant
from app.models.user import User
from app.services.audit import record_audit

logger = get_logger("app.moderation")

# What the moderated member reads. Localized here (fr/en/es, ADR-022) — the MJML shell only
# carries the chrome; title/body always come from the caller.
_MODERATION_TITLE = {
    "warn": {
        "fr": "Un rappel des règles NewHere",
        "en": "A reminder of the NewHere rules",
        "es": "Un recordatorio de las normas de NewHere",
    },
    "suspend": {
        "fr": "Votre compte NewHere a été suspendu",
        "en": "Your NewHere account has been suspended",
        "es": "Tu cuenta de NewHere ha sido suspendida",
    },
}
_MODERATION_BODY = {
    "warn": {
        "fr": (
            "Un signalement nous a été transmis au sujet de votre compte. Après examen, nous "
            "vous adressons un simple rappel : NewHere réunit des personnes qui viennent "
            "d'arriver dans la ville, et chacun doit pouvoir s'y sentir en sécurité. Votre "
            "compte reste actif."
        ),
        "en": (
            "A report was raised about your account. After review, this is simply a reminder: "
            "NewHere brings together people who have just arrived in the city, and everyone "
            "must be able to feel safe here. Your account stays active."
        ),
        "es": (
            "Hemos recibido un informe sobre tu cuenta. Tras revisarlo, esto es solo un "
            "recordatorio: NewHere reúne a personas que acaban de llegar a la ciudad, y todo "
            "el mundo debe poder sentirse seguro. Tu cuenta sigue activa."
        ),
    },
    "suspend": {
        "fr": (
            "Après examen d'un signalement, votre compte NewHere a été suspendu : vous ne "
            "pouvez plus vous connecter ni participer aux événements. Si vous pensez qu'il "
            "s'agit d'une erreur, répondez à cet email."
        ),
        "en": (
            "After reviewing a report, your NewHere account has been suspended: you can no "
            "longer sign in or take part in events. If you believe this is a mistake, reply "
            "to this email."
        ),
        "es": (
            "Tras revisar un informe, tu cuenta de NewHere ha sido suspendida: ya no puedes "
            "iniciar sesión ni participar en eventos. Si crees que se trata de un error, "
            "responde a este correo."
        ),
    },
}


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


def block_user(db: Session, current_user: CurrentUser, target_user_id: uuid.UUID) -> None:
    """Block another account directly, without going through an occurrence's participant list.

    Blocking used to be reachable only from the event where you met — so from "Rencontres", the
    one screen where you actually want it, there was no way out (client feedback 2026-08-17)."""
    if target_user_id == current_user.id:
        raise problem("invalid_match_target", "You cannot block yourself.")
    if db.get(User, target_user_id) is None:
        raise problem("user_not_found")
    exists = db.execute(
        select(UserBlock.id).where(
            UserBlock.blocker_id == current_user.id, UserBlock.blocked_id == target_user_id
        )
    ).first()
    if exists is None:
        db.add(UserBlock(blocker_id=current_user.id, blocked_id=target_user_id))
        db.flush()
    logger.info(
        "user_blocked",
        extra={
            "extra_fields": {
                "blocker_id": str(current_user.id),
                "blocked_id": str(target_user_id),
                "from": "matches",
            }
        },
    )


def report_user(
    db: Session,
    current_user: CurrentUser,
    target_user_id: uuid.UUID,
    reason: str,
    details: str | None = None,
) -> UserReport:
    """Report another account from the connections list (same queue as the participant flow)."""
    if target_user_id == current_user.id:
        raise problem("invalid_match_target", "You cannot report yourself.")
    if db.get(User, target_user_id) is None:
        raise problem("user_not_found")
    report = UserReport(
        reporter_id=current_user.id,
        reported_user_id=target_user_id,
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
                "reported_user_id": str(target_user_id),
                "reason": reason,
            }
        },
    )
    return report


def list_reports(db: Session, *, status: str | None = None) -> list[dict]:
    """Reports for the admin moderation queue, newest first.

    Carries what a moderator needs to actually decide (ADR-079): who is involved (id + name, not
    just an email), when, how it was closed, and how many other reports that account already has —
    one report is noise, three is a pattern."""
    reporter = User.__table__.alias("reporter")
    reported = User.__table__.alias("reported")
    stmt = (
        select(
            UserReport.id,
            UserReport.reporter_id,
            reporter.c.email,
            reporter.c.display_name,
            UserReport.reported_user_id,
            reported.c.email,
            reported.c.display_name,
            reported.c.status,
            UserReport.reason,
            UserReport.details,
            UserReport.status,
            UserReport.resolution,
            UserReport.resolution_note,
            UserReport.resolved_at,
            UserReport.created_at,
        )
        .join(reporter, reporter.c.id == UserReport.reporter_id)
        .join(reported, reported.c.id == UserReport.reported_user_id)
        .order_by(UserReport.created_at.desc())
    )
    if status:
        stmt = stmt.where(UserReport.status == status)
    rows = db.execute(stmt).all()

    count_rows = db.execute(
        select(UserReport.reported_user_id, func.count(UserReport.id)).group_by(
            UserReport.reported_user_id
        )
    ).all()
    counts: dict[uuid.UUID, int] = dict(count_rows)  # type: ignore[arg-type]
    return [
        {
            "id": r[0],
            "reporter_id": r[1],
            "reporter_email": r[2],
            "reporter_name": r[3],
            "reported_user_id": r[4],
            "reported_email": r[5],
            "reported_name": r[6],
            "reported_account_status": r[7],
            "reason": r[8],
            "details": r[9],
            "status": r[10],
            "resolution": r[11],
            "resolution_note": r[12],
            "resolved_at": r[13],
            "created_at": r[14],
            "reports_against_user": counts.get(r[4], 0),
        }
        for r in rows
    ]


def _notify_moderation(db: Session, user: User, action: str, note: str | None) -> None:
    """Tell the moderated member what happened. Best-effort: a delivery failure must not roll
    back the moderation decision itself."""
    from app.services.notifications import create_notification, dispatch

    locale = user.locale if user.locale in ("fr", "en", "es") else "fr"
    title = _MODERATION_TITLE[action][locale]
    body = _MODERATION_BODY[action][locale]
    if note:
        body += "\n\n" + {"fr": "Motif : ", "en": "Reason: ", "es": "Motivo: "}[locale] + note
    try:
        notif = create_notification(
            db, user.id, type="moderation", channel="email", title=title, body=body
        )
        dispatch(db, notif, user)
    except Exception as exc:  # pragma: no cover - transport failures are logged, never fatal
        logger.warning(
            "moderation_notice_failed",
            extra={"extra_fields": {"user_id": str(user.id), "error": str(exc)}},
        )


def resolve_report(
    db: Session,
    current_user: CurrentUser,
    report_id: uuid.UUID,
    action: str,
    note: str | None = None,
) -> UserReport:
    """Close a report with an explicit outcome (ADR-079).

    `dismiss` files it with no effect; `warn` emails the reported member; `suspend` also locks
    the account (`users.status`), which `get_current_user` refuses on the next request."""
    if action not in REPORT_ACTIONS:
        raise problem("invalid_moderation_action", f"Unknown action '{action}'.")
    report = db.get(UserReport, report_id)
    if report is None:
        raise problem("report_not_found")
    if report.status != "open":
        raise problem("report_already_resolved")

    target = db.get(User, report.reported_user_id)
    if target is None:
        raise problem("user_not_found")

    if action == "suspend":
        target.status = "suspended"
    report.status = "reviewed"
    report.resolution = action
    report.resolution_note = note
    report.resolved_by_id = current_user.id
    report.resolved_at = datetime.now(UTC)
    db.flush()

    if action in ("warn", "suspend"):
        _notify_moderation(db, target, action, note)

    record_audit(
        db,
        admin_user_id=current_user.id,
        action=f"report_{action}",
        entity_type="user_report",
        entity_id=report.id,
        meta={"reported_user_id": str(target.id), "note": note},
    )
    logger.info(
        "report_resolved",
        extra={
            "extra_fields": {
                "report_id": str(report.id),
                "action": action,
                "reported_user_id": str(target.id),
                "moderator_id": str(current_user.id),
            }
        },
    )
    return report


def set_user_suspended(
    db: Session, current_user: CurrentUser, user_id: uuid.UUID, *, suspended: bool
) -> User:
    """Suspend or reinstate an account from the member sheet, outside any specific report."""
    user = db.get(User, user_id)
    if user is None:
        raise problem("user_not_found")
    if user.id == current_user.id:
        raise problem("forbidden", "You cannot suspend your own account.")
    if user.status not in ("active", "suspended"):
        # An anonymized account (ADR-015) is already gone; suspending it means nothing.
        raise problem("forbidden", "This account is closed.")

    user.status = "suspended" if suspended else "active"
    db.flush()
    if suspended:
        _notify_moderation(db, user, "suspend", None)
    record_audit(
        db,
        admin_user_id=current_user.id,
        action="user_suspended" if suspended else "user_reinstated",
        entity_type="user",
        entity_id=user.id,
    )
    logger.info(
        "user_suspension_changed",
        extra={"extra_fields": {"user_id": str(user.id), "suspended": suspended}},
    )
    return user
