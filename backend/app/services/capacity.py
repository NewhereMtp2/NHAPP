"""Per-occurrence capacity counting (ADR-018).

Seats taken are counted live, never stored: one query over `event_participants` (the single
admission table — free + paid, accounts + anonymous, ADR-024). Sold-out is
`seats_taken >= capacity`; capacity null = unlimited.
"""

from __future__ import annotations

import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.event import EventOccurrence
from app.models.participant import EventParticipant


def seats_taken(db: Session, occurrence_id: uuid.UUID) -> int:
    return int(
        db.execute(
            select(func.count())
            .select_from(EventParticipant)
            .where(
                EventParticipant.occurrence_id == occurrence_id,
                EventParticipant.status == "registered",
            )
        ).scalar_one()
    )


def seats_remaining(db: Session, occurrence: EventOccurrence) -> int | None:
    if occurrence.capacity is None:
        return None
    return max(0, occurrence.capacity - seats_taken(db, occurrence.id))


def is_sold_out(db: Session, occurrence: EventOccurrence) -> bool:
    if occurrence.capacity is None:
        return False
    return seats_taken(db, occurrence.id) >= occurrence.capacity
