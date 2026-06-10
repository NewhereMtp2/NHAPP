"""Invitation acceptance (invitee side). Authenticated but NOT subscription-gated: the
invitee isn't a partner yet, and accepting is what grants them the role."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, get_current_user
from app.core.analytics import track
from app.db.session import get_db
from app.schemas.invitation import AcceptInviteRequest, InvitationInfo
from app.schemas.partner import PartnerContext
from app.services.invitations import accept_invitation, invitation_info

router = APIRouter(tags=["partner"])


@router.get("/partner/invitations/{token}", response_model=InvitationInfo)
def get_invitation(token: str, db: Session = Depends(get_db)) -> InvitationInfo:
    # Public: the token is the secret (magic link), so the accept page can show context
    # and prefill the bound email before the invitee has an account.
    return InvitationInfo(**invitation_info(db, token))


@router.post("/partner/invitations/accept", response_model=PartnerContext)
def accept_invite(
    body: AcceptInviteRequest,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PartnerContext:
    partner = accept_invitation(db, current_user, body.token)
    track("partner_invite_accepted", {"partner_id": str(partner.id)})
    return PartnerContext(
        id=partner.id,
        name=partner.name,
        city_id=partner.city_id,
        organization_id=partner.organization_id,
        role="partner_admin",
    )
