from __future__ import annotations

import uuid

from pydantic import BaseModel


class ParticipantResponse(BaseModel):
    participant_id: uuid.UUID
    display_name: str
