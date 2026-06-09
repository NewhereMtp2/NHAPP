from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict


class NotificationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    type: str
    channel: str
    status: str
    title: str
    body: str
    created_at: datetime


class NotificationPreferenceUpdate(BaseModel):
    whatsapp_enabled: bool | None = None
    email_enabled: bool | None = None
    push_enabled: bool | None = None
    in_app_enabled: bool | None = None


class NotificationPreferenceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    whatsapp_enabled: bool
    email_enabled: bool
    push_enabled: bool
    in_app_enabled: bool
