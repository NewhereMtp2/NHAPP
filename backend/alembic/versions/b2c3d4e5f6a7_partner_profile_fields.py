"""partners: address + social links (partner profile, partner.md)

Revision ID: b2c3d4e5f6a7
Revises: a1b2c3d4e5f6
Create Date: 2026-06-19 01:40:00.000000
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "b2c3d4e5f6a7"
down_revision: str | None = "a1b2c3d4e5f6"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("partners", sa.Column("address", sa.Text(), nullable=True))
    op.add_column("partners", sa.Column("instagram", sa.String(), nullable=True))
    op.add_column("partners", sa.Column("facebook", sa.String(), nullable=True))
    op.add_column("partners", sa.Column("linkedin", sa.String(), nullable=True))


def downgrade() -> None:
    op.drop_column("partners", "linkedin")
    op.drop_column("partners", "facebook")
    op.drop_column("partners", "instagram")
    op.drop_column("partners", "address")
