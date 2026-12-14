"""onboarding_other_answers: free text for « Autre » on Q2 situation and Q5 needs (ADR-101)

Revision ID: a7b8c9d0e1f2
Revises: f4c7d8e9a0b1
"""

import sqlalchemy as sa

from alembic import op

revision = "a7b8c9d0e1f2"
down_revision = "f4c7d8e9a0b1"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("user_profiles", sa.Column("situation_other", sa.String(), nullable=True))
    op.add_column("user_profiles", sa.Column("priority_needs_other", sa.String(), nullable=True))


def downgrade() -> None:
    op.drop_column("user_profiles", "priority_needs_other")
    op.drop_column("user_profiles", "situation_other")
