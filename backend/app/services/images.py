"""Attach/remove images on events and offers (ADR-032/039).

Uploads go direct-to-storage via a presigned PUT (`/uploads/presign`); this persists the resulting
`object_url` as an `images` row keyed by `(entity_type, entity_id)`. Edit rights are the same as the
owning event/offer (one dispatcher), so a partner can only touch their own content.
"""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.errors import problem
from app.core.logging import get_logger
from app.models.event import Image
from app.models.offer import Offer

logger = get_logger("app.images")

_ENTITY_TYPES = ("event", "offer")


def _authorize_entity(
    db: Session, current_user: CurrentUser, entity_type: str, entity_id: uuid.UUID
) -> None:
    if entity_type == "event":
        from app.models.event import Event
        from app.services.events import authorize_event_edit

        event = db.get(Event, entity_id)
        if event is None:
            raise problem("event_not_found")
        authorize_event_edit(db, current_user, event)
    elif entity_type == "offer":
        from app.services.offers import authorize_offer_edit

        offer = db.get(Offer, entity_id)
        if offer is None:
            raise problem("offer_not_found")
        authorize_offer_edit(db, current_user, offer)
    else:
        raise problem("invalid_entity_type")


def attach_image(
    db: Session,
    current_user: CurrentUser,
    entity_type: str,
    entity_id: uuid.UUID,
    url: str,
    *,
    is_cover: bool = False,
    sort_order: int = 0,
    is_external: bool = False,
) -> Image:
    if entity_type not in _ENTITY_TYPES:
        raise problem("invalid_entity_type")
    _authorize_entity(db, current_user, entity_type, entity_id)
    if is_cover:  # at most one cover per entity
        db.query(Image).filter(
            Image.entity_type == entity_type,
            Image.entity_id == entity_id,
            Image.is_cover.is_(True),
        ).update({Image.is_cover: False}, synchronize_session=False)
    image = Image(
        entity_type=entity_type,
        entity_id=entity_id,
        url=url,
        is_cover=is_cover,
        sort_order=sort_order,
        is_external=is_external,
    )
    db.add(image)
    db.flush()
    logger.info(
        "image_attached",
        extra={
            "extra_fields": {
                "image_id": str(image.id),
                "entity_type": entity_type,
                "entity_id": str(entity_id),
                "is_cover": is_cover,
            }
        },
    )
    return image


def delete_image(db: Session, current_user: CurrentUser, image_id: uuid.UUID) -> None:
    image = db.get(Image, image_id)
    if image is None:
        raise problem("image_not_found")
    _authorize_entity(db, current_user, image.entity_type, image.entity_id)
    db.delete(image)
    db.flush()
    logger.info("image_deleted", extra={"extra_fields": {"image_id": str(image_id)}})


def list_images(db: Session, entity_type: str, entity_id: uuid.UUID) -> list[Image]:
    return list(
        db.execute(
            select(Image)
            .where(Image.entity_type == entity_type, Image.entity_id == entity_id)
            .order_by(Image.is_cover.desc(), Image.sort_order)
        ).scalars()
    )


def cover_urls(db: Session, entity_type: str, entity_ids: list[uuid.UUID]) -> dict[uuid.UUID, str]:
    """Cover URL per entity (cover first, else lowest sort_order) — one query, for listings."""
    if not entity_ids:
        return {}
    rows = db.execute(
        select(Image.entity_id, Image.url)
        .where(Image.entity_type == entity_type, Image.entity_id.in_(entity_ids))
        .order_by(Image.entity_id, Image.is_cover.desc(), Image.sort_order)
    ).all()
    out: dict[uuid.UUID, str] = {}
    for entity_id, url in rows:
        out.setdefault(entity_id, url)  # first row per entity = its cover
    return out
