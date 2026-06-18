"""offers.discount_pct/gift_text + offer_redemptions.times_used (user.md)

Revision ID: a1b2c3d4e5f6
Revises: f3a9c2d1e5b7
Create Date: 2026-06-18 23:50:00.000000
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "a1b2c3d4e5f6"
down_revision: str | None = "f3a9c2d1e5b7"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("offers", sa.Column("discount_pct", sa.Integer(), nullable=True))
    op.add_column("offers", sa.Column("gift_text", sa.Text(), nullable=True))
    op.add_column(
        "offer_redemptions",
        sa.Column("times_used", sa.Integer(), nullable=False, server_default="1"),
    )


def downgrade() -> None:
    op.drop_column("offer_redemptions", "times_used")
    op.drop_column("offers", "gift_text")
    op.drop_column("offers", "discount_pct")
