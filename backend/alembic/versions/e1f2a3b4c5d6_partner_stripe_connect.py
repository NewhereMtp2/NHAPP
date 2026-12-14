"""Partner Stripe Connect account (ADR-105).

Revision ID: e1f2a3b4c5d6
Revises: d0e1f2a3b4c5
"""

import sqlalchemy as sa
from alembic import op

revision = "e1f2a3b4c5d6"
down_revision = "d0e1f2a3b4c5"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("partners", sa.Column("stripe_account_id", sa.String(), nullable=True))
    op.create_unique_constraint("uq_partners_stripe_account_id", "partners", ["stripe_account_id"])
    for name in ("stripe_charges_enabled", "stripe_payouts_enabled", "stripe_details_submitted"):
        op.add_column(
            "partners",
            sa.Column(name, sa.Boolean(), nullable=False, server_default=sa.false()),
        )
    op.add_column("partners", sa.Column("stripe_disabled_reason", sa.String(), nullable=True))
    op.add_column(
        "partners",
        sa.Column("stripe_fees_payer", sa.String(), nullable=False, server_default="partner"),
    )
    op.add_column("partners", sa.Column("commission_rate_pct", sa.Float(), nullable=True))


def downgrade() -> None:
    for name in (
        "commission_rate_pct",
        "stripe_fees_payer",
        "stripe_disabled_reason",
        "stripe_details_submitted",
        "stripe_payouts_enabled",
        "stripe_charges_enabled",
    ):
        op.drop_column("partners", name)
    op.drop_constraint("uq_partners_stripe_account_id", "partners", type_="unique")
    op.drop_column("partners", "stripe_account_id")
