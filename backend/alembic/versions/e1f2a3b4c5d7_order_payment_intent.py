"""event_orders.stripe_payment_intent_id — one-click manual refund reference (ADR-073)

Revision ID: e1f2a3b4c5d7
Revises: d0e1f2a3b4c6
Create Date: 2026-07-17 19:00:00.000000
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "e1f2a3b4c5d7"
down_revision: str | None = "d0e1f2a3b4c6"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "event_orders",
        sa.Column("stripe_payment_intent_id", sa.String(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("event_orders", "stripe_payment_intent_id")
