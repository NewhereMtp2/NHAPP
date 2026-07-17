"""events.moderation_note + offers.moderation_note — partner content review (ADR-072)

Revision ID: d0e1f2a3b4c6
Revises: c9d1e2f3a4b5
Create Date: 2026-07-17 18:10:00.000000
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "d0e1f2a3b4c6"
down_revision: str | None = "c9d1e2f3a4b5"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("events", sa.Column("moderation_note", sa.Text(), nullable=True))
    op.add_column("offers", sa.Column("moderation_note", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("offers", "moderation_note")
    op.drop_column("events", "moderation_note")
