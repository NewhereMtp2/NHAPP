"""Per-occurrence capacity counting (ADR-018).

Seats taken are counted live, never stored as a counter: confirmed free registrations
plus valid paid tickets (accounts + anonymous, one pool). Tickets are added in J4.
Sold-out is `seats_taken >= capacity`; capacity null = unlimited.
"""

from __future__ import annotations

import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.event import EventOccurrence


def seats_taken(db: Session, occurrence_id: uuid.UUID) -> int:
    from app.models.registration import EventRegistration  # local import: added in J3 inc.16

    free = db.execute(
        select(func.count())
        .select_from(EventRegistration)
        .where(
            EventRegistration.occurrence_id == occurrence_id,
            EventRegistration.status == "registered",
        )
    ).scalar_one()

    paid = 0
    try:
        from app.models.payment import EventTicket  # added in J4

        paid = db.execute(
            select(func.count())
            .select_from(EventTicket)
            .where(
                EventTicket.occurrence_id == occurrence_id,
                EventTicket.status == "paid",
            )
        ).scalar_one()
    except ImportError:
        paid = 0

    return int(free) + int(paid)


def seats_remaining(db: Session, occurrence: EventOccurrence) -> int | None:
    if occurrence.capacity is None:
        return None
    return max(0, occurrence.capacity - seats_taken(db, occurrence.id))


def is_sold_out(db: Session, occurrence: EventOccurrence) -> bool:
    if occurrence.capacity is None:
        return False
    return seats_taken(db, occurrence.id) >= occurrence.capacity
