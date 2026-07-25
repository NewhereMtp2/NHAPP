"""offers.price_cents + offers.affiliate_url — facial price for non-members, affiliate destination

Revision ID: f2b3c4d5e6a8
Revises: e1f2a3b4c5d7
Create Date: 2026-07-25 14:00:00.000000
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "f2b3c4d5e6a8"
down_revision: str | None = "e1f2a3b4c5d7"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("offers", sa.Column("price_cents", sa.Integer(), nullable=True))
    op.add_column("offers", sa.Column("affiliate_url", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("offers", "affiliate_url")
    op.drop_column("offers", "price_cents")
