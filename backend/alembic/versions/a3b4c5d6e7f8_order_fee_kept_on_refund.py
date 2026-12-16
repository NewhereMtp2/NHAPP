"""Whether New Here kept its fee when a partner sale was refunded (ADR-107).

Revision ID: a3b4c5d6e7f8
Revises: f2a3b4c5d6e7
"""

import sqlalchemy as sa
from alembic import op

revision = "a3b4c5d6e7f8"
down_revision = "f2a3b4c5d6e7"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("event_orders", sa.Column("application_fee_kept", sa.Boolean(), nullable=True))


def downgrade() -> None:
    op.drop_column("event_orders", "application_fee_kept")
