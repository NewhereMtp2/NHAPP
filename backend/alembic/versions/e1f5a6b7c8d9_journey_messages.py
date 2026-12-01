"""journey_messages: arrival-journey reminders sent (ADR-094)

Revision ID: e1f5a6b7c8d9
Revises: d9e4f5a6b7c8
Create Date: 2026-12-01 09:00:00.000000
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "e1f5a6b7c8d9"
down_revision: str | None = "d9e4f5a6b7c8"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "journey_messages",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("code", sa.String(), nullable=False),
        sa.Column("recipient", sa.String(), nullable=False, index=True),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=True),
        sa.Column(
            "occurrence_id", sa.Uuid(), sa.ForeignKey("event_occurrences.id"), nullable=True
        ),
        sa.Column(
            "sent_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.UniqueConstraint("code", "recipient", "occurrence_id"),
    )


def downgrade() -> None:
    op.drop_table("journey_messages")
