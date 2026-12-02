"""matching_b3_form: match context + explicit matching consent on user_profiles (ADR-095)

Revision ID: f4c7d8e9a0b1
Revises: e1f5a6b7c8d9
"""

import sqlalchemy as sa

from alembic import op

revision = "f4c7d8e9a0b1"
down_revision = "e1f5a6b7c8d9"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("user_profiles", sa.Column("match_context", sa.String(), nullable=True))
    op.add_column(
        "user_profiles",
        sa.Column("matching_consent_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("user_profiles", "matching_consent_at")
    op.drop_column("user_profiles", "match_context")
