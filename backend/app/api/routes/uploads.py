"""Direct-to-storage uploads via presigned URLs (ADR-039). Admin/partner only.

The client PUTs the file to `upload_url`, then persists `object_url` on the relevant row
(e.g. an `images` record). Keeps large blobs off the API process.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends

from app.api.deps import CurrentUser
from app.core.authz import require_roles
from app.providers.storage import get_storage_provider
from app.schemas.upload import PresignRequest, PresignResponse

router = APIRouter(tags=["uploads"])

_EDITOR_ROLES = ("admin", "super_admin", "partner_admin", "partner_member")


@router.post("/uploads/presign", response_model=PresignResponse)
def presign_upload(
    body: PresignRequest,
    _: CurrentUser = Depends(require_roles(*_EDITOR_ROLES)),
) -> PresignResponse:
    storage = get_storage_provider()
    key = storage.object_key(body.entity_type, body.filename)
    return PresignResponse(
        key=key,
        upload_url=storage.presigned_put(key, body.content_type),
        object_url=storage.public_url(key),
    )
