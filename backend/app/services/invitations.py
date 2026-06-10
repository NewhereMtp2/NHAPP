"""Partner invitation lifecycle: create (admin), inspect, accept (invitee).

Accepting creates an organization_members row linking the current user to the partner's org
with the invited role — that's what grants the partner_admin/member capability.
"""

from __future__ import annotations

import secrets
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.authz import assert_same_city
from app.core.config import get_settings
from app.core.logging import get_logger
from app.core.problem import ProblemException
from app.models.invitation import PartnerInvitation
from app.models.organization import OrganizationMember, Partner
from app.models.user import User

logger = get_logger("app.invitations")
INVITE_TTL = timedelta(days=14)
VALID_ROLES = ("partner_admin", "partner_member")


def _invite_url(token: str) -> str:
    return f"{get_settings().app_url}/partner/accept?token={token}"


def create_invitation(
    db: Session,
    current_user: CurrentUser,
    partner_id: uuid.UUID,
    email: str | None,
    role: str,
) -> PartnerInvitation:
    if role not in VALID_ROLES:
        raise ProblemException(422, "invalid_role", "Unprocessable Entity", "Unknown role.")
    partner = db.get(Partner, partner_id)
    if partner is None:
        raise ProblemException(404, "not_found", "Not Found", "Partner not found.")
    assert_same_city(current_user, partner.city_id)

    invite = PartnerInvitation(
        organization_id=partner.organization_id,
        partner_id=partner.id,
        email=email,
        role=role,
        token=secrets.token_urlsafe(24),
        status="pending",
        invited_by=current_user.id,
        expires_at=datetime.now(UTC) + INVITE_TTL,
    )
    db.add(invite)
    db.flush()
    logger.info(
        "invitation_created",
        extra={
            "extra_fields": {
                "partner_id": str(partner_id),
                "role": role,
                "bound_email": email,
                "invitation_id": str(invite.id),
            }
        },
    )
    return invite


def _load_pending(db: Session, token: str) -> PartnerInvitation:
    invite = db.execute(
        select(PartnerInvitation).where(PartnerInvitation.token == token)
    ).scalar_one_or_none()
    if invite is None:
        raise ProblemException(404, "not_found", "Not Found", "Invitation not found.")
    return invite


def invitation_info(db: Session, token: str) -> dict:
    invite = _load_pending(db, token)
    partner = db.get(Partner, invite.partner_id) if invite.partner_id else None
    return {
        "token": invite.token,
        "partner_name": partner.name if partner else "NewHere",
        "email": invite.email,
        "role": invite.role,
        "status": invite.status,
        "expired": invite.expires_at < datetime.now(UTC),
    }


def accept_invitation(db: Session, current_user: CurrentUser, token: str) -> Partner:
    invite = _load_pending(db, token)
    if invite.status != "pending":
        raise ProblemException(409, "invite_not_pending", "Conflict", "Invitation already used.")
    if invite.expires_at < datetime.now(UTC):
        raise ProblemException(410, "invite_expired", "Gone", "Invitation has expired.")
    if invite.email and invite.email.lower() != current_user.email.lower():
        raise ProblemException(
            403, "invite_email_mismatch", "Forbidden", "This invitation is for another email."
        )

    # Idempotent membership (no unique constraint on (org, user), so check first).
    existing = db.execute(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == invite.organization_id,
            OrganizationMember.user_id == current_user.id,
        )
    ).scalar_one_or_none()
    if existing is None:
        db.add(
            OrganizationMember(
                organization_id=invite.organization_id,
                user_id=current_user.id,
                role=invite.role,
            )
        )
    invite.status = "accepted"
    invite.accepted_by = current_user.id
    invite.accepted_at = datetime.now(UTC)
    db.flush()

    partner = (
        db.execute(select(Partner).where(Partner.organization_id == invite.organization_id))
        .scalars()
        .first()
    )
    if partner is None:
        raise ProblemException(404, "not_found", "Not Found", "Partner not found.")

    # Default the partner's home city to the partner's city so city-scoped reads (event
    # detail/list, check-in) work. Don't override an existing home city.
    user = db.get(User, current_user.id)
    if user is not None and user.city_id is None:
        user.city_id = partner.city_id
        db.flush()
    logger.info(
        "partner_onboarded",
        extra={
            "extra_fields": {
                "user_id": str(current_user.id),
                "partner_id": str(partner.id),
                "role": invite.role,
            }
        },
    )
    return partner
