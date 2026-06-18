"""Admin review queue for scraped events (ADR-036). Admin-only; scraped events are not
public before approval."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.analytics import track
from app.core.authz import require_roles
from app.db.session import get_db
from app.providers.vectors import VectorIndex, get_vector_index
from app.schemas.event import EventDetail
from app.schemas.ingestion import ScrapedEventResponse
from app.services.events import build_detail
from app.services.ingestion import approve_scraped_event, list_queue, reject_scraped_event

router = APIRouter(tags=["admin"])

_ADMIN = ("admin", "super_admin")


@router.get("/admin/scraped-events", response_model=list[ScrapedEventResponse])
def admin_list_scraped(
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> list[ScrapedEventResponse]:
    return [ScrapedEventResponse.from_row(r) for r in list_queue(db, current_user)]


@router.post("/admin/scraped-events/{scraped_id}/approve", response_model=EventDetail)
def admin_approve_scraped(
    scraped_id: uuid.UUID,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
    index: VectorIndex = Depends(get_vector_index),
) -> EventDetail:
    event = approve_scraped_event(db, current_user, scraped_id, index)
    track("scraped_event_approved", {"event_id": str(event.id)})
    return build_detail(db, event, upcoming_only=False)


@router.post("/admin/scraped-events/{scraped_id}/reject", response_model=ScrapedEventResponse)
def admin_reject_scraped(
    scraped_id: uuid.UUID,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
) -> ScrapedEventResponse:
    row = reject_scraped_event(db, current_user, scraped_id)
    return ScrapedEventResponse.from_row(row)
