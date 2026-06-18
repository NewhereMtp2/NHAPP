"""images.is_external — uploaded vs externally-referenced image (ADR-036)

Revision ID: e7c1a9d2f4b8
Revises: d4e8f1a2b6c7
Create Date: 2026-06-18 16:10:00.000000
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "e7c1a9d2f4b8"
down_revision: str | None = "d4e8f1a2b6c7"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "images",
        sa.Column("is_external", sa.Boolean(), nullable=False, server_default="false"),
    )


def downgrade() -> None:
    op.drop_column("images", "is_external")
