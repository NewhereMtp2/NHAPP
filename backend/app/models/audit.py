"""Admin audit trail (05-data-model `admin_audit_logs`).

Append-only record of privileged admin actions (e.g. cancelling an occurrence and the
resulting refund list, ADR-031). Separate from operational job/webhook logs and from
product analytics (ADR-038). The Python attribute is `meta` because `metadata` is reserved
by SQLAlchemy's declarative base; the DB column stays `metadata`.
"""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, uuid_pk


class AdminAuditLog(Base):
    __tablename__ = "admin_audit_logs"

    id: Mapped[uuid.UUID] = uuid_pk()
    admin_user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"), index=True)
    action: Mapped[str] = mapped_column(String, index=True)  # e.g. 'cancel_occurrence'
    entity_type: Mapped[str] = mapped_column(String)  # e.g. 'event_occurrence'
    entity_id: Mapped[uuid.UUID | None] = mapped_column(nullable=True)
    meta: Mapped[dict] = mapped_column("metadata", JSONB, default=dict)
    # The partner the action concerns, and the changed values (ADR-111): the partner's
    # « Historique » tab reads these.
    partner_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("partners.id"), nullable=True, index=True
    )
    before: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    after: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
