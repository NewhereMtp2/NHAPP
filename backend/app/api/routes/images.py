"""Attach/remove images on events & offers (admin/partner; ownership enforced in the service)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.analytics import track
from app.core.authz import require_roles
from app.db.session import get_db
from app.schemas.event import ImageAttachRequest, ImageResponse
from app.services.images import attach_image, delete_image

router = APIRouter(tags=["images"])

_EDITOR_ROLES = ("admin", "super_admin", "partner_admin", "partner_member")


@router.post("/images", response_model=ImageResponse, status_code=201)
def post_image(
    body: ImageAttachRequest,
    current_user: CurrentUser = Depends(require_roles(*_EDITOR_ROLES)),
    db: Session = Depends(get_db),
) -> ImageResponse:
    image = attach_image(
        db,
        current_user,
        body.entity_type,
        body.entity_id,
        body.url,
        is_cover=body.is_cover,
        sort_order=body.sort_order,
    )
    track("image_attached", {"entity_type": body.entity_type})
    return ImageResponse(
        id=image.id,
        url=image.url,
        is_cover=image.is_cover,
        sort_order=image.sort_order,
        is_external=image.is_external,
    )


@router.delete("/images/{image_id}", status_code=204)
def remove_image(
    image_id: uuid.UUID,
    current_user: CurrentUser = Depends(require_roles(*_EDITOR_ROLES)),
    db: Session = Depends(get_db),
) -> None:
    delete_image(db, current_user, image_id)
