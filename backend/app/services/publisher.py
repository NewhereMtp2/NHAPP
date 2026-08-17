"""Resolve the `publisher` view-model for events/offers (ADR-048).

Ownership is data (`partner_id`), presentation is a computed block: a partner's name/logo when
owned by a partner, else the NewHere first-party brand (config-driven for MVP). Read-only.
"""

from __future__ import annotations

import uuid

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.organization import Partner
from app.schemas.publisher import PublisherInfo


def resolve_publisher(db: Session, partner_id: uuid.UUID | None) -> PublisherInfo:
    if partner_id is not None:
        partner = db.get(Partner, partner_id)
        if partner is not None:
            return PublisherInfo(
                name=partner.name,
                logo_url=partner.logo_url,
                website_url=partner.website_url,
                is_first_party=False,
                partner_id=partner.id,
                languages=list(partner.languages or []),
                contact_email=partner.contact_email,
                contact_phone=partner.contact_phone,
                terms=partner.terms,
                keywords=list(partner.keywords or []),
            )
    # NULL owner (or a vanished partner) → the NewHere brand.
    s = get_settings()
    return PublisherInfo(
        name=s.newhere_brand_name,
        logo_url=s.newhere_brand_logo_url or None,
        website_url=s.newhere_brand_website_url or None,
        is_first_party=True,
    )
