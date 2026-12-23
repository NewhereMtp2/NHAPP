"""Partner portal helpers: which partners a user manages, and their events.

A user manages a partner if they are a member of that partner's organization
(organization_members). Used by the /partner self-service surface.
"""

from __future__ import annotations

import uuid

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.authz import assert_same_city
from app.core.logging import get_logger
from app.core.tenancy import resolve_current_city
from app.models.event import Event, EventOccurrence
from app.models.invitation import PartnerInvitation
from app.models.organization import Organization, OrganizationMember, Partner
from app.models.user import User
from app.schemas.partner import PartnerCreate

logger = get_logger("app.partner")


def create_partner(db: Session, current_user: CurrentUser, body: PartnerCreate) -> Partner:
    # Defaults to the active city when omitted (ADR-057); explicit city still honored.
    city_id = body.city_id or resolve_current_city(db).id
    assert_same_city(current_user, city_id)
    org = Organization(name=body.organization_name or body.name)
    db.add(org)
    db.flush()
    partner = Partner(
        organization_id=org.id,
        city_id=city_id,
        name=body.name,
        description=body.description,
        website_url=body.website_url,
    )
    db.add(partner)
    db.flush()
    logger.info(
        "partner_created",
        extra={
            "extra_fields": {
                "partner_id": str(partner.id),
                "name": partner.name,
                "city_id": str(partner.city_id),
            }
        },
    )
    return partner


def managed_partners(db: Session, user_id: uuid.UUID) -> list[tuple[Partner, str]]:
    rows = db.execute(
        select(Partner, OrganizationMember.role)
        .join(OrganizationMember, OrganizationMember.organization_id == Partner.organization_id)
        .where(OrganizationMember.user_id == user_id)
        .order_by(Partner.name)
    ).all()
    return [(partner, role) for partner, role in rows]


def managed_partner_ids(db: Session, user_id: uuid.UUID) -> set[uuid.UUID]:
    return {p.id for p, _ in managed_partners(db, user_id)}


def get_managed_partner(db: Session, current_user: CurrentUser, partner_id: uuid.UUID) -> Partner:
    """Resolve a partner the caller manages (org membership) or may administer (staff city)."""
    from app.core.errors import problem

    partner = db.get(Partner, partner_id)
    if partner is None:
        raise problem("partner_not_found")
    if partner_id in managed_partner_ids(db, current_user.id):
        return partner
    if current_user.has_role("admin", "super_admin"):
        assert_same_city(current_user, partner.city_id)
        return partner
    raise problem("forbidden", "Not a member of this partner.")


def _normalize_billing(fields: dict) -> None:
    """Billing identity for commission invoices (ADR-109): SIREN = 9 digits, intra-EU VAT number
    = 2-letter country + 2 to 13 characters, country = ISO 2 letters. Spaces, dots and dashes
    are tolerated."""
    import re

    from app.core.errors import problem

    if fields.get("siren"):
        fields["siren"] = re.sub(r"[\s.\-]", "", fields["siren"])
        if not re.fullmatch(r"\d{9}", fields["siren"]):
            raise problem("invalid_siren")
    if fields.get("vat_number"):
        fields["vat_number"] = re.sub(r"[\s.\-]", "", fields["vat_number"]).upper()
        if not re.fullmatch(r"[A-Z]{2}[0-9A-Z]{2,13}", fields["vat_number"]):
            raise problem("invalid_vat_number")
    if fields.get("billing_country"):
        fields["billing_country"] = fields["billing_country"].strip().upper()
        if not re.fullmatch(r"[A-Z]{2}", fields["billing_country"]):
            raise problem("invalid_billing_country")


def update_partner_profile(
    db: Session, current_user: CurrentUser, partner_id: uuid.UUID, fields: dict
) -> Partner:
    """Update the partner's public profile (partner.md). Only set keys are applied; '' clears
    an optional field."""
    from app.core.errors import problem
    from app.services.offer_wizard import LEGAL_FORMS, VAT_REGIMES

    partner = get_managed_partner(db, current_user, partner_id)
    for key, allowed in (("legal_form", LEGAL_FORMS), ("vat_regime", VAT_REGIMES)):
        if fields.get(key) and fields[key] not in allowed:
            raise problem("invalid_partner_profile", f"Unknown {key}.")
    _normalize_billing(fields)
    from datetime import UTC, datetime

    partner.profile_updated_at = datetime.now(UTC)
    for key, value in fields.items():
        if value is None:
            continue
        if key == "name":
            partner.name = value or partner.name  # name stays required
        elif key in ("languages", "keywords"):
            # Lists, possibly empty to clear — never None here, so `or None` must not run.
            partner.keywords = value if key == "keywords" else partner.keywords
            partner.languages = value if key == "languages" else partner.languages
        else:
            setattr(partner, key, value or None)
    db.flush()
    logger.info("partner_profile_updated", extra={"extra_fields": {"partner_id": str(partner_id)}})
    return partner


def admin_partner_overview(
    db: Session, current_user: CurrentUser, q: str | None = None
) -> list[dict]:
    """Partners (city-scoped) with their members and pending-invite count, for the admin UI.
    `q` filters on the partner name, a member's email, or a pending invitation's email."""
    stmt = select(Partner).where(Partner.status != "deleted").order_by(Partner.name)
    if not current_user.can_access_all_cities:
        stmt = stmt.where(Partner.city_id.in_(current_user.allowed_city_ids))
    if q and q.strip():
        like = f"%{q.strip()}%"
        member_email = (
            select(1)
            .select_from(OrganizationMember)
            .join(User, User.id == OrganizationMember.user_id)
            .where(
                OrganizationMember.organization_id == Partner.organization_id,
                User.email.ilike(like),
            )
            .exists()
        )
        invite_email = (
            select(1)
            .select_from(PartnerInvitation)
            .where(PartnerInvitation.partner_id == Partner.id, PartnerInvitation.email.ilike(like))
            .exists()
        )
        stmt = stmt.where(or_(Partner.name.ilike(like), member_email, invite_email))
    partners = list(db.execute(stmt).scalars())

    out: list[dict] = []
    for p in partners:
        members = db.execute(
            select(
                User.email,
                User.display_name,
                OrganizationMember.role,
                OrganizationMember.created_at,
            )
            .join(OrganizationMember, OrganizationMember.user_id == User.id)
            .where(OrganizationMember.organization_id == p.organization_id)
            .order_by(OrganizationMember.created_at)
        ).all()
        pending = db.execute(
            select(func.count())
            .select_from(PartnerInvitation)
            .where(PartnerInvitation.partner_id == p.id, PartnerInvitation.status == "pending")
        ).scalar_one()
        out.append(
            {
                "id": p.id,
                "name": p.name,
                "city_id": p.city_id,
                "status": p.status,
                "members": [
                    {"email": e, "display_name": dn, "role": r, "joined_at": j}
                    for e, dn, r, j in members
                ],
                "pending_invites": int(pending),
                # A joined member means the invitation was finalized and the account exists.
                "account_created": bool(members),
            }
        )
    return out


def list_partner_events(db: Session, user_id: uuid.UUID) -> list[Event]:
    ids = managed_partner_ids(db, user_id)
    if not ids:
        return []
    return list(
        db.execute(
            select(Event).where(Event.partner_id.in_(ids)).order_by(Event.created_at.desc())
        ).scalars()
    )


def remove_partner(db: Session, current_user: CurrentUser, partner_id: uuid.UUID) -> str:
    """Admin removes a partner from the platform (ADR-101) — the partner-level twin of ADR-073.

    Every event and offer goes the ADR-073 way (deleted if untouched, else archived with refunds),
    coupons are disabled, pending invitations revoked and the team loses portal access. The
    partner row itself is hard-deleted when nothing points at it any more; when accounting or
    attribution records still do (orders, participants, members acquired through it), it is kept
    as `status='deleted'`, hidden everywhere, so those records stay readable. Returns which."""
    from sqlalchemy import delete as sa_delete

    from app.core.errors import problem
    from app.models.offer import Offer
    from app.models.participant import EventParticipant, EventWaitlistEntry
    from app.models.payment import EventOrder
    from app.models.promo import PromoCode, PromoCodeRedemption
    from app.services import events as event_service
    from app.services import offers as offer_service

    partner = db.get(Partner, partner_id)
    if partner is None or partner.status == "deleted":
        raise problem("partner_not_found")
    assert_same_city(current_user, partner.city_id)

    for event in list(db.execute(select(Event).where(Event.partner_id == partner_id)).scalars()):
        used = db.scalar(
            select(func.count())
            .select_from(EventParticipant)
            .join(EventOccurrence, EventOccurrence.id == EventParticipant.occurrence_id)
            .where(EventOccurrence.event_id == event.id)
        )
        if not used:
            event_service.delete_event(db, current_user, event.id)
        elif event.status != "archived":
            event_service.archive_event(db, current_user, event.id)
    for offer in list(db.execute(select(Offer).where(Offer.partner_id == partner_id)).scalars()):
        if offer_service._redemption_count(db, offer.id) == 0:
            offer_service.delete_offer(db, current_user, offer.id)
        else:
            offer.status = "archived"

    promos = list(
        db.execute(select(PromoCode).where(PromoCode.owner_partner_id == partner_id)).scalars()
    )
    for promo in promos:
        redeemed = db.scalar(
            select(func.count())
            .select_from(PromoCodeRedemption)
            .where(PromoCodeRedemption.promo_code_id == promo.id)
        )
        if redeemed:
            promo.status = "disabled"
        else:
            db.delete(promo)
    # Invitation links are access, not history: none survives the partner.
    db.execute(sa_delete(PartnerInvitation).where(PartnerInvitation.partner_id == partner_id))
    # Portal access: the team's membership of this partner's organization.
    others = db.scalar(
        select(func.count())
        .select_from(Partner)
        .where(Partner.organization_id == partner.organization_id, Partner.id != partner_id)
    )
    if not others:
        db.execute(
            sa_delete(OrganizationMember).where(
                OrganizationMember.organization_id == partner.organization_id
            )
        )
    db.flush()

    referenced = any(
        db.scalar(select(func.count()).select_from(model).where(column == partner_id))
        for model, column in (
            (Event, Event.partner_id),
            (Offer, Offer.partner_id),
            (PromoCode, PromoCode.owner_partner_id),
            (EventParticipant, EventParticipant.ref_partner_id),
            (EventWaitlistEntry, EventWaitlistEntry.ref_partner_id),
            (EventOrder, EventOrder.ref_partner_id),
            (User, User.referral_partner_id),
        )
    )
    if referenced:
        partner.status = "deleted"
        mode = "archived"
    else:
        db.delete(partner)
        mode = "deleted"
    db.flush()
    logger.info(
        "partner_removed", extra={"extra_fields": {"partner_id": str(partner_id), "mode": mode}}
    )
    return mode
