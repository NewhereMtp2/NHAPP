"""Admin « Partenaires » section (ADR-037, ADR-111): list, invite, suspend / reactivate /
archive, hard delete without history, type and badge, invitation reminders, history.
Admin-only, not subscription-gated. « Remove » (ADR-101) is gone."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.analytics import track
from app.core.authz import require_roles
from app.db.session import get_db
from app.models.city import City
from app.models.invitation import PartnerInvitation
from app.schemas.invitation import CityOption, PartnerInviteRequest, PartnerInviteResponse
from app.schemas.partner import (
    PartnerAdminCreate,
    PartnerAdminCreated,
    PartnerAdminPage,
    PartnerAdminView,
    PartnerCodePreview,
    PartnerCreate,
    PartnerHistoryEntry,
    PartnerPayments,
    PartnerPaymentTerms,
    PartnerResponse,
    PartnerStatusChange,
    PartnerTypeChange,
    PartnerVerifiedChange,
    RemindAllResult,
)
from app.services import partner_admin as pa
from app.services.invitations import _invite_url, create_invitation
from app.services.partner import create_partner

router = APIRouter(tags=["admin"])

_ADMIN = ("admin", "super_admin")


@router.get("/admin/cities", response_model=list[CityOption])
def admin_cities(
    _: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> list[City]:
    return list(
        db.execute(select(City).where(City.is_active.is_(True)).order_by(City.name)).scalars()
    )


@router.get("/admin/partners", response_model=PartnerAdminPage)
def admin_list_partners(
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
    q: str | None = Query(default=None, description="name, member/invite email or code"),
    status: str | None = Query(default=None),
    type: str | None = Query(default=None),
    period_days: int | None = Query(default=None, ge=1, le=3660),
    sort: str = Query(default="name"),
    desc: bool = Query(default=False),
    page: int = Query(default=1, ge=1),
) -> PartnerAdminPage:
    """« Tous les partenaires » (ADR-111): server-side search, filters, sort, 50 per page.
    Archived partners only with `status=archived`."""
    return PartnerAdminPage(
        **pa.list_partners(
            db,
            current_user,
            q=q,
            status=status,
            type=type,
            period_days=period_days,
            sort=sort,
            desc=desc,
            page=page,
        )
    )


@router.get("/admin/partners/code-preview", response_model=PartnerCodePreview)
def admin_partner_code_preview(
    name: str = Query(min_length=1),
    _: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> PartnerCodePreview:
    """The code shown before sending the invitation. Indicative: the code is fixed at creation
    (a concurrent creation may take this one, then another is drawn)."""
    from app.services.partner_code import generate_partner_code

    return PartnerCodePreview(code=generate_partner_code(db, name))


@router.post("/admin/partners", response_model=PartnerResponse, status_code=201)
def admin_create_partner(
    body: PartnerCreate,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> PartnerResponse:
    """Create a partner only (no invitation): status « À inviter »."""
    partner = create_partner(db, current_user, body)
    track("partner_created", {"partner_id": str(partner.id)})
    return PartnerResponse.model_validate(partner, from_attributes=True)


@router.post("/admin/partners/onboard", response_model=PartnerAdminCreated, status_code=201)
def admin_onboard_partner(
    body: PartnerAdminCreate,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> PartnerAdminCreated:
    """« Inviter un partenaire »: name, type, optional email. With an email the invitation is
    sent; without one the admin gets the link to copy. Either way an invitation exists."""
    from app.services.invitations import send_invitation_email

    partner = create_partner(db, current_user, PartnerCreate(name=body.name, type=body.type))
    email = body.email.strip().lower() if body.email and body.email.strip() else None
    invite = create_invitation(db, current_user, partner.id, email, "partner_admin")
    emailed = send_invitation_email(db, invite) if email else False
    track("partner_created", {"partner_id": str(partner.id), "emailed": emailed})
    return PartnerAdminCreated(
        partner=PartnerAdminView(**pa.partner_detail(db, current_user, partner.id)),
        invitation_url=_invite_url(invite.token),
        emailed=emailed,
    )


@router.get("/admin/partners/{partner_id}", response_model=PartnerAdminView)
def admin_get_partner(
    partner_id: uuid.UUID,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> PartnerAdminView:
    return PartnerAdminView(**pa.partner_detail(db, current_user, partner_id))


@router.post("/admin/partners/{partner_id}/suspend", response_model=PartnerAdminView)
def admin_suspend_partner(
    partner_id: uuid.UUID,
    body: PartnerStatusChange,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> PartnerAdminView:
    """Hide the partner's offers and events, deactivate its code. Nothing is cancelled or
    refunded: sold tickets stay valid."""
    pa.suspend_partner(db, current_user, partner_id, body.reason)
    track("partner_suspended", {"partner_id": str(partner_id)})
    return PartnerAdminView(**pa.partner_detail(db, current_user, partner_id))


@router.post("/admin/partners/{partner_id}/reactivate", response_model=PartnerAdminView)
def admin_reactivate_partner(
    partner_id: uuid.UUID,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> PartnerAdminView:
    pa.reactivate_partner(db, current_user, partner_id)
    track("partner_reactivated", {"partner_id": str(partner_id)})
    return PartnerAdminView(**pa.partner_detail(db, current_user, partner_id))


@router.post("/admin/partners/{partner_id}/archive", response_model=PartnerAdminView)
def admin_archive_partner(
    partner_id: uuid.UUID,
    body: PartnerStatusChange,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> PartnerAdminView:
    """The partner leaves. Content hidden, team access ended, future dates NOT cancelled."""
    pa.archive_partner(db, current_user, partner_id, body.reason)
    track("partner_archived", {"partner_id": str(partner_id)})
    return PartnerAdminView(**pa.partner_detail(db, current_user, partner_id))


@router.delete("/admin/partners/{partner_id}", status_code=204)
def admin_delete_partner(
    partner_id: uuid.UUID,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> Response:
    """Hard delete, only for a partner without any history; else 409 `partner_has_history`."""
    pa.delete_partner(db, current_user, partner_id)
    track("partner_deleted", {"partner_id": str(partner_id)})
    return Response(status_code=204)


@router.put("/admin/partners/{partner_id}/type", response_model=PartnerAdminView)
def admin_partner_type(
    partner_id: uuid.UUID,
    body: PartnerTypeChange,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> PartnerAdminView:
    pa.set_partner_type(db, current_user, partner_id, body.type)
    return PartnerAdminView(**pa.partner_detail(db, current_user, partner_id))


@router.put("/admin/partners/{partner_id}/verified", response_model=PartnerAdminView)
def admin_partner_verified(
    partner_id: uuid.UUID,
    body: PartnerVerifiedChange,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> PartnerAdminView:
    pa.set_partner_verified(db, current_user, partner_id, body.verified)
    return PartnerAdminView(**pa.partner_detail(db, current_user, partner_id))


@router.get("/admin/partners/{partner_id}/history", response_model=list[PartnerHistoryEntry])
def admin_partner_history(
    partner_id: uuid.UUID,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> list[PartnerHistoryEntry]:
    return [PartnerHistoryEntry(**h) for h in pa.partner_history(db, current_user, partner_id)]


@router.post("/admin/partners/{partner_id}/invite", response_model=PartnerInviteResponse)
def admin_invite_partner(
    partner_id: uuid.UUID,
    body: PartnerInviteRequest,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> PartnerInviteResponse:
    from app.services.invitations import send_invitation_email

    email = str(body.email) if body.email else None
    invite = create_invitation(db, current_user, partner_id, email, body.role)
    emailed = send_invitation_email(db, invite) if email else False
    track("partner_invited", {"partner_id": str(partner_id), "emailed": emailed})
    return _invite_response(invite, emailed)


def _invite_response(i: PartnerInvitation, emailed: bool) -> PartnerInviteResponse:
    return PartnerInviteResponse(
        id=i.id,
        token=i.token,
        url=_invite_url(i.token),
        email=i.email,
        role=i.role,
        status=i.status,
        expires_at=i.expires_at,
        emailed=emailed,
        created_at=i.created_at,
        reminded_at=i.reminded_at,
        accepted_at=i.accepted_at,
        cancelled_at=i.cancelled_at,
    )


@router.get("/admin/partners/{partner_id}/invitations", response_model=list[PartnerInviteResponse])
def admin_list_invitations(
    partner_id: uuid.UUID,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> list[PartnerInviteResponse]:
    pa.partner_detail(db, current_user, partner_id)  # city scope
    rows = db.execute(
        select(PartnerInvitation)
        .where(PartnerInvitation.partner_id == partner_id)
        .order_by(PartnerInvitation.created_at.desc())
    ).scalars()
    return [_invite_response(i, bool(i.email)) for i in rows]


@router.post(
    "/admin/partners/{partner_id}/invitations/{invitation_id}/remind",
    response_model=PartnerInviteResponse,
)
def admin_remind_invitation(
    partner_id: uuid.UUID,
    invitation_id: uuid.UUID,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> PartnerInviteResponse:
    invite, emailed = pa.remind_invitation(db, current_user, partner_id, invitation_id)
    return _invite_response(invite, emailed)


@router.post(
    "/admin/partners/{partner_id}/invitations/{invitation_id}/cancel",
    response_model=PartnerInviteResponse,
)
def admin_cancel_invitation(
    partner_id: uuid.UUID,
    invitation_id: uuid.UUID,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> PartnerInviteResponse:
    invite = pa.cancel_invitation(db, current_user, partner_id, invitation_id)
    return _invite_response(invite, False)


@router.post("/admin/partner-invitations/remind-stale", response_model=RemindAllResult)
def admin_remind_stale_invitations(
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> RemindAllResult:
    """« Relancer tout »: pending invitations unanswered for 7 days."""
    return RemindAllResult(reminded=pa.remind_stale_invitations(db, current_user))


@router.put("/admin/partners/{partner_id}/payment-terms", response_model=PartnerPayments)
def admin_partner_payment_terms(
    partner_id: uuid.UUID,
    body: PartnerPaymentTerms,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> PartnerPayments:
    """Who bears the Stripe fees for this partner (sets the 10 % / 15 % default commission,
    ADR-104) and an optional per-partner rate override."""
    from app.services import stripe_connect

    partner = stripe_connect.set_terms(
        db,
        current_user,
        partner_id,
        fees_payer=body.fees_payer,
        commission_rate_pct=body.commission_rate_pct,
    )
    return PartnerPayments(**stripe_connect.summary(partner))
