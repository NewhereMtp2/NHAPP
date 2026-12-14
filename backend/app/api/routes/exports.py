"""CSV / PDF data exports (ADR-103). Admin: their cities; partner: their own data."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, get_current_user
from app.core.analytics import track
from app.db.session import get_db
from app.services.exports import export

router = APIRouter(tags=["exports"])


@router.get("/exports/{dataset}", response_class=Response)
def download_export(
    dataset: str,
    format: str = Query(default="csv", pattern="^(csv|pdf)$"),
    partner_id: uuid.UUID | None = Query(default=None),
    event_id: uuid.UUID | None = Query(default=None),
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    """`partner_id` set → that partner's data (membership checked); unset → admin export."""
    body, media_type, filename = export(
        db, user, dataset, format, partner_id=partner_id, event_id=event_id
    )
    track("data_exported", {"dataset": dataset, "format": format})
    return Response(
        body,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
