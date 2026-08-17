"""Attach/remove images on events & offers (admin/partner; ownership enforced in the service)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.analytics import track
from app.core.authz import require_roles
from app.db.session import get_db
from app.schemas.event import ImageAttachRequest, ImageReorderRequest, ImageResponse
from app.services.images import attach_image, delete_image, reorder_images, set_cover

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


@router.post("/images/{image_id}/cover", response_model=ImageResponse)
def post_image_cover(
    image_id: uuid.UUID,
    current_user: CurrentUser = Depends(require_roles(*_EDITOR_ROLES)),
    db: Session = Depends(get_db),
) -> ImageResponse:
    """Choose which image is the cover (ADR-085). Uploading order used to decide it, with no way
    to change your mind afterwards (client feedback 2026-08-17)."""
    image = set_cover(db, current_user, image_id)
    track("image_cover_set", {"entity_type": image.entity_type})
    return ImageResponse(
        id=image.id,
        url=image.url,
        is_cover=image.is_cover,
        sort_order=image.sort_order,
        is_external=image.is_external,
    )


@router.post("/images/reorder", response_model=list[ImageResponse])
def post_images_reorder(
    body: ImageReorderRequest,
    current_user: CurrentUser = Depends(require_roles(*_EDITOR_ROLES)),
    db: Session = Depends(get_db),
) -> list[ImageResponse]:
    """Persist the gallery order (ADR-085)."""
    images = reorder_images(db, current_user, body.entity_type, body.entity_id, body.image_ids)
    track("images_reordered", {"entity_type": body.entity_type})
    return [
        ImageResponse(
            id=i.id,
            url=i.url,
            is_cover=i.is_cover,
            sort_order=i.sort_order,
            is_external=i.is_external,
        )
        for i in images
    ]


@router.delete("/images/{image_id}", status_code=204)
def remove_image(
    image_id: uuid.UUID,
    current_user: CurrentUser = Depends(require_roles(*_EDITOR_ROLES)),
    db: Session = Depends(get_db),
) -> None:
    delete_image(db, current_user, image_id)
