"""Ticket orders charged on the partner's connected account (lot D2, ADR-106).

Revision ID: f2a3b4c5d6e7
Revises: e1f2a3b4c5d6
"""

import sqlalchemy as sa
from alembic import op

revision = "f2a3b4c5d6e7"
down_revision = "e1f2a3b4c5d6"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("event_orders", sa.Column("stripe_account_id", sa.String(), nullable=True))
    op.add_column("event_orders", sa.Column("application_fee_cents", sa.Integer(), nullable=True))


def downgrade() -> None:
    op.drop_column("event_orders", "application_fee_cents")
    op.drop_column("event_orders", "stripe_account_id")
