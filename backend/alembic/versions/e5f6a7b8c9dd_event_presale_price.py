"""events: early-bird price and its deadline

A partner asked to run a presale cheaper than the standard price up to a date (ADR-085). Kept on
the event, not the occurrence: the price is a definition-level property already.

Revision ID: e5f6a7b8c9dd
Revises: d4e5f6a7b8cc
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision: str = "e5f6a7b8c9dd"
down_revision: str | None = "d4e5f6a7b8cc"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("events", sa.Column("presale_price_cents", sa.Integer(), nullable=True))
    op.add_column(
        "events", sa.Column("presale_until", sa.DateTime(timezone=True), nullable=True)
    )


def downgrade() -> None:
    op.drop_column("events", "presale_until")
    op.drop_column("events", "presale_price_cents")
