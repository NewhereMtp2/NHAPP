"""Operational job log (05-data-model `job_logs`).

Append-only record of background jobs (scraping runs today, ADR-036). Distinct from
`admin_audit_logs` (privileged *admin* actions, which require an admin user) and from product
analytics (`track`, ADR-038): these are *system* jobs with no human actor. The Python attribute is
`meta` because `metadata` is reserved by SQLAlchemy's declarative base; the DB column stays
`metadata`.
"""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import DateTime, String, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, uuid_pk


class JobLog(Base):
    __tablename__ = "job_logs"

    id: Mapped[uuid.UUID] = uuid_pk()
    job_type: Mapped[str] = mapped_column(String, index=True)  # e.g. 'scrape'
    job_id: Mapped[str | None] = mapped_column(String, nullable=True)  # correlate start/finish
    status: Mapped[str] = mapped_column(String)  # 'started' | 'finished' | 'failed'
    message: Mapped[str | None] = mapped_column(String, nullable=True)
    meta: Mapped[dict] = mapped_column("metadata", JSONB, default=dict)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False, index=True
    )
