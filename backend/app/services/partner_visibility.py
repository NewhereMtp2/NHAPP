"""What a suspended or archived partner hides (ADR-111): its events and offers leave every public
and member listing and stop selling, without being cancelled. Tickets already sold stay valid
(check-in, « Mes billets » and refunds do not go through these filters)."""

from __future__ import annotations

import uuid

from sqlalchemy import ColumnElement, or_, select
from sqlalchemy.orm import Session

HIDDEN_STATUSES = ("suspended", "archived")


def partner_shown(partner_col) -> ColumnElement[bool]:
    """SQL filter: the row has no partner (New Here's own) or its partner is not hidden."""
    from app.models.organization import Partner

    hidden = select(Partner.id).where(Partner.status.in_(HIDDEN_STATUSES))
    return or_(partner_col.is_(None), partner_col.not_in(hidden))


def partner_hidden(db: Session, partner_id: uuid.UUID | None) -> bool:
    if partner_id is None:
        return False
    from app.models.organization import Partner

    partner = db.get(Partner, partner_id)
    return partner is not None and partner.status in HIDDEN_STATUSES
