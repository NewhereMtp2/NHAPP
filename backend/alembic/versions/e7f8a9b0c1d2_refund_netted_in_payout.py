"""Partner refunds netted out of the next payout (ADR-108 amendment).

Revision ID: e7f8a9b0c1d2
Revises: d6e7f8a9b0c1
"""

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from alembic import op

revision = "e7f8a9b0c1d2"
down_revision = "d6e7f8a9b0c1"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "event_orders",
        sa.Column(
            "refund_payout_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("partner_payouts.id"),
            nullable=True,
        ),
    )
    op.create_index("ix_event_orders_refund_payout_id", "event_orders", ["refund_payout_id"])


def downgrade() -> None:
    op.drop_index("ix_event_orders_refund_payout_id", table_name="event_orders")
    op.drop_column("event_orders", "refund_payout_id")
