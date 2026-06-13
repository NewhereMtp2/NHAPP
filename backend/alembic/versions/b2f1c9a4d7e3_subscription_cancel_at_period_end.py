"""subscription cancel-at-period-end (ADR-059)

Revision ID: b2f1c9a4d7e3
Revises: f146b500bdf6
Create Date: 2026-06-13 11:30:00.000000
"""

from __future__ import annotations

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = 'b2f1c9a4d7e3'
down_revision: str | None = 'f146b500bdf6'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        'subscriptions',
        sa.Column(
            'cancel_at_period_end', sa.Boolean(), nullable=False, server_default=sa.false()
        ),
    )
    op.add_column(
        'subscriptions',
        sa.Column('canceled_at', sa.DateTime(timezone=True), nullable=True),
    )
    # Drop the server_default now that existing rows are backfilled; the app sets it explicitly.
    op.alter_column('subscriptions', 'cancel_at_period_end', server_default=None)


def downgrade() -> None:
    op.drop_column('subscriptions', 'canceled_at')
    op.drop_column('subscriptions', 'cancel_at_period_end')
