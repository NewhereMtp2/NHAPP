"""Admin/back-office partner management (ADR-037): create partners, list them, and invite
people to onboard via a magic link (optionally emailed). Admin-only, not subscription-gated.
"""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.analytics import track
from app.core.authz import require_roles
from app.core.config import get_settings
from app.db.session import get_db
from app.models.city import City
from app.models.invitation import PartnerInvitation
from app.providers.notifications import get_notification_provider
from app.schemas.invitation import CityOption, PartnerInviteRequest, PartnerInviteResponse
from app.schemas.partner import (
    PartnerAdminView,
    PartnerCreate,
    PartnerPayments,
    PartnerPaymentTerms,
    PartnerResponse,
)
from app.services.email_render import render_email
from app.services.invitations import _invite_url, create_invitation
from app.services.partner import admin_partner_overview, create_partner, remove_partner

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


@router.get("/admin/partners", response_model=list[PartnerAdminView])
def admin_list_partners(
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
    q: str | None = Query(default=None, description="search by name / member or invite email"),
) -> list[PartnerAdminView]:
    return [PartnerAdminView(**p) for p in admin_partner_overview(db, current_user, q)]


@router.post("/admin/partners", response_model=PartnerResponse, status_code=201)
def admin_create_partner(
    body: PartnerCreate,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> PartnerResponse:
    partner = create_partner(db, current_user, body)
    track("partner_created", {"partner_id": str(partner.id)})
    return PartnerResponse.model_validate(partner, from_attributes=True)


@router.delete("/admin/partners/{partner_id}")
def admin_remove_partner(
    partner_id: uuid.UUID,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    """Remove a partner from the platform (ADR-101): its events/offers are deleted or archived
    (ADR-073), coupons disabled, team access revoked. `mode` says whether the row was deleted
    or kept, hidden, for the accounting records that still point at it."""
    mode = remove_partner(db, current_user, partner_id)
    track("partner_removed", {"partner_id": str(partner_id), "mode": mode})
    return {"mode": mode}


@router.post("/admin/partners/{partner_id}/invite", response_model=PartnerInviteResponse)
def admin_invite_partner(
    partner_id: uuid.UUID,
    body: PartnerInviteRequest,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> PartnerInviteResponse:
    email = str(body.email) if body.email else None
    invite = create_invitation(db, current_user, partner_id, email, body.role)
    url = _invite_url(invite.token)

    emailed = False
    if email:
        from app.models.organization import Partner

        partner = db.get(Partner, partner_id)
        partner_name = partner.name if partner else "NewHere"
        html = render_email(
            "partner_invitation",
            "fr",
            {
                "title": f"Votre invitation à gérer {partner_name} sur NewHere",
                "body": (
                    f"Vous êtes invité·e à gérer {partner_name} sur NewHere. Créez votre compte "
                    "pour publier vos événements et vos offres auprès de la communauté locale."
                ),
                "partner_name": partner_name,
                "invite_url": url,
            },
        )
        result = get_notification_provider().send(
            channel="email",
            to=email,
            title=f"Votre invitation à gérer {partner_name} sur NewHere",
            body=(
                f"Vous êtes invité·e à gérer {partner_name} sur NewHere. Créez votre compte pour "
                f"publier vos événements et vos offres : {url}"
            ),
            html=html,
        )
        # Honest flag: the stub transport doesn't actually deliver (only dev_email/real do).
        emailed = result.status == "sent" and get_settings().notification_transport != "stub"

    track("partner_invited", {"partner_id": str(partner_id), "emailed": emailed})
    return PartnerInviteResponse(
        id=invite.id,
        token=invite.token,
        url=url,
        email=invite.email,
        role=invite.role,
        status=invite.status,
        expires_at=invite.expires_at,
        emailed=emailed,
    )


@router.get("/admin/partners/{partner_id}/invitations", response_model=list[PartnerInviteResponse])
def admin_list_invitations(
    partner_id: uuid.UUID,
    _: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> list[PartnerInviteResponse]:
    rows = db.execute(
        select(PartnerInvitation)
        .where(PartnerInvitation.partner_id == partner_id)
        .order_by(PartnerInvitation.created_at.desc())
    ).scalars()
    return [
        PartnerInviteResponse(
            id=i.id,
            token=i.token,
            url=_invite_url(i.token),
            email=i.email,
            role=i.role,
            status=i.status,
            expires_at=i.expires_at,
            emailed=bool(i.email),
        )
        for i in rows
    ]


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
