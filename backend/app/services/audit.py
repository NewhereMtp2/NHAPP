"""Helper to append an admin audit-log row (ADR-031; 05-data-model `admin_audit_logs`)."""

from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy.orm import Session

from app.models.audit import AdminAuditLog


def record_audit(
    db: Session,
    *,
    admin_user_id: uuid.UUID,
    action: str,
    entity_type: str,
    entity_id: uuid.UUID | None = None,
    meta: dict[str, Any] | None = None,
    partner_id: uuid.UUID | None = None,
    before: dict[str, Any] | None = None,
    after: dict[str, Any] | None = None,
) -> AdminAuditLog:
    """Append an append-only audit entry for a privileged admin action."""
    row = AdminAuditLog(
        admin_user_id=admin_user_id,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        meta=meta or {},
        partner_id=partner_id,
        before=before,
        after=after,
    )
    db.add(row)
    db.flush()
    return row
