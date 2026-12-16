"""Actual Stripe fee on partner sales, trued up after payment (ADR-110).

Revision ID: d6e7f8a9b0c1
Revises: c5d6e7f8a9b0
"""

import sqlalchemy as sa
from alembic import op

revision = "d6e7f8a9b0c1"
down_revision = "c5d6e7f8a9b0"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("event_orders", sa.Column("stripe_fee_cents", sa.Integer(), nullable=True))
    op.add_column(
        "event_orders",
        sa.Column("payment_fee_settled_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("event_orders", "payment_fee_settled_at")
    op.drop_column("event_orders", "stripe_fee_cents")
