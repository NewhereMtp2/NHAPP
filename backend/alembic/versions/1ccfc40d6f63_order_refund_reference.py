"""order refund reference (ADR-088)

A refund is now issued through the payment provider before the order is marked refunded, so the
order carries the provider's refund id and the moment it happened.

Revision ID: 1ccfc40d6f63
Revises: 57fcae47e6c5
Create Date: 2026-08-18
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "1ccfc40d6f63"
down_revision: str | None = "57fcae47e6c5"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("event_orders", sa.Column("stripe_refund_id", sa.String(), nullable=True))
    op.add_column(
        "event_orders", sa.Column("refunded_at", sa.DateTime(timezone=True), nullable=True)
    )


def downgrade() -> None:
    op.drop_column("event_orders", "refunded_at")
    op.drop_column("event_orders", "stripe_refund_id")
