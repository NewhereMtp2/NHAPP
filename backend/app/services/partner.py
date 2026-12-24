"""Partner portal helpers: which partners a user manages, and their events.

A user manages a partner if they are a member of that partner's organization
(organization_members). Used by the /partner self-service surface.
"""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.authz import assert_same_city
from app.core.logging import get_logger
from app.core.tenancy import resolve_current_city
from app.models.event import Event
from app.models.organization import Organization, OrganizationMember, Partner
from app.schemas.partner import PartnerCreate

logger = get_logger("app.partner")


def create_partner(db: Session, current_user: CurrentUser, body: PartnerCreate) -> Partner:
    # Defaults to the active city when omitted (ADR-057); explicit city still honored.
    city_id = body.city_id or resolve_current_city(db).id
    assert_same_city(current_user, city_id)
    org = Organization(name=body.organization_name or body.name)
    db.add(org)
    db.flush()
    from app.core.errors import problem
    from app.services.audit import record_audit
    from app.services.partner_code import generate_partner_code

    if body.type not in ("partenaire", "city_connector"):
        raise problem("invalid_partner_type")
    partner = Partner(
        organization_id=org.id,
        city_id=city_id,
        name=body.name,
        description=body.description,
        website_url=body.website_url,
        type=body.type,
        ref_code=generate_partner_code(db, body.name),
    )
    db.add(partner)
    db.flush()
    record_audit(
        db,
        admin_user_id=current_user.id,
        action="partner_created",
        entity_type="partner",
        entity_id=partner.id,
        partner_id=partner.id,
        after={"name": partner.name, "type": partner.type, "code": partner.ref_code},
    )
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
        .where(OrganizationMember.user_id == user_id, Partner.status != "archived")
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

    by_admin = partner_id not in managed_partner_ids(db, current_user.id)
    before = {k: getattr(partner, k, None) for k in fields if fields[k] is not None}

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
    if by_admin:
        from app.services.partner_admin import audit_profile_change

        after = {k: getattr(partner, k, None) for k in before}
        audit_profile_change(db, current_user, partner, before, after)
    logger.info("partner_profile_updated", extra={"extra_fields": {"partner_id": str(partner_id)}})
    return partner


def list_partner_events(db: Session, user_id: uuid.UUID) -> list[Event]:
    ids = managed_partner_ids(db, user_id)
    if not ids:
        return []
    return list(
        db.execute(
            select(Event).where(Event.partner_id.in_(ids)).order_by(Event.created_at.desc())
        ).scalars()
    )
