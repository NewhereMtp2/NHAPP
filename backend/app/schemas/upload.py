from __future__ import annotations

from pydantic import BaseModel


class PresignRequest(BaseModel):
    entity_type: str  # 'event' | 'offer' | 'avatar'
    filename: str
    content_type: str = "application/octet-stream"


class AvatarPresignRequest(BaseModel):
    filename: str
    content_type: str = "application/octet-stream"


class PresignResponse(BaseModel):
    key: str
    upload_url: str  # PUT the file here (direct-to-storage)
    object_url: str  # store this on images.url / users.avatar_url
