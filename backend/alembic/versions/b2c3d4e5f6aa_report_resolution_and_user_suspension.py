"""user_reports resolution fields (a signalement can now actually be handled)

The moderation queue was read-only: it listed reports and offered no action (ADR-079).

Revision ID: b2c3d4e5f6aa
Revises: a1b2c3d4e5f9
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision: str = "b2c3d4e5f6aa"
down_revision: str | None = "a1b2c3d4e5f9"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("user_reports", sa.Column("resolution", sa.String(), nullable=True))
    op.add_column("user_reports", sa.Column("resolution_note", sa.Text(), nullable=True))
    op.add_column(
        "user_reports",
        sa.Column("resolved_by_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=True),
    )
    op.add_column(
        "user_reports", sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True)
    )


def downgrade() -> None:
    op.drop_column("user_reports", "resolved_at")
    op.drop_column("user_reports", "resolved_by_id")
    op.drop_column("user_reports", "resolution_note")
    op.drop_column("user_reports", "resolution")
