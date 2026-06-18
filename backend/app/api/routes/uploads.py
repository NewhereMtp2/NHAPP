"""Direct-to-storage uploads via presigned URLs (ADR-039). Admin/partner only.

The client PUTs the file to `upload_url`, then persists `object_url` on the relevant row
(e.g. an `images` record). Keeps large blobs off the API process.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends

from app.api.deps import CurrentUser, get_current_user
from app.core.authz import require_roles
from app.providers.storage import get_storage_provider
from app.schemas.upload import AvatarPresignRequest, PresignRequest, PresignResponse

router = APIRouter(tags=["uploads"])

_EDITOR_ROLES = ("admin", "super_admin", "partner_admin", "partner_member")


def _presign(entity_type: str, filename: str, content_type: str) -> PresignResponse:
    storage = get_storage_provider()
    key = storage.object_key(entity_type, filename)
    return PresignResponse(
        key=key,
        upload_url=storage.presigned_put(key, content_type),
        object_url=storage.public_url(key),
    )


@router.post("/uploads/presign", response_model=PresignResponse)
def presign_upload(
    body: PresignRequest,
    _: CurrentUser = Depends(require_roles(*_EDITOR_ROLES)),
) -> PresignResponse:
    return _presign(body.entity_type, body.filename, body.content_type)


@router.post("/uploads/avatar-presign", response_model=PresignResponse)
def presign_avatar(
    body: AvatarPresignRequest,
    _: CurrentUser = Depends(get_current_user),
) -> PresignResponse:
    """Any authenticated user can upload their own profile picture (object stored under
    the `avatar` prefix; the URL is then saved via PATCH /profile)."""
    return _presign("avatar", body.filename, body.content_type)
