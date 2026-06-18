"""events.tags — free-form LLM-extracted themes (ADR-019/036)

Revision ID: d4e8f1a2b6c7
Revises: b2f1c9a4d7e3
Create Date: 2026-06-18 14:45:00.000000
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "d4e8f1a2b6c7"
down_revision: str | None = "b2f1c9a4d7e3"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "events",
        sa.Column(
            "tags",
            postgresql.ARRAY(sa.String()),
            nullable=False,
            server_default="{}",
        ),
    )


def downgrade() -> None:
    op.drop_column("events", "tags")
