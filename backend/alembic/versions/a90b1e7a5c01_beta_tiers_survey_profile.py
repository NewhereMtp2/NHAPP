"""beta: survey responses, arrival situation, shared contact channels (ADR-090)

Revision ID: a90b1e7a5c01
Revises: 1ccfc40d6f63
"""

from __future__ import annotations

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "a90b1e7a5c01"
down_revision = "1ccfc40d6f63"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("user_profiles", sa.Column("arrival_situation", sa.String(), nullable=True))
    op.add_column(
        "user_profiles",
        sa.Column(
            "shared_contact_channels",
            postgresql.ARRAY(sa.String()),
            nullable=False,
            server_default="{phone,whatsapp,telegram,instagram}",
        ),
    )
    op.create_table(
        "beta_survey_responses",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("city_id", sa.Uuid(), sa.ForeignKey("cities.id"), nullable=True),
        sa.Column("answers", postgresql.JSONB(), nullable=False, server_default="{}"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index(
        "ix_beta_survey_responses_user_id", "beta_survey_responses", ["user_id"], unique=True
    )
    op.create_index("ix_beta_survey_responses_city_id", "beta_survey_responses", ["city_id"])


def downgrade() -> None:
    op.drop_index("ix_beta_survey_responses_city_id", "beta_survey_responses")
    op.drop_index("ix_beta_survey_responses_user_id", "beta_survey_responses")
    op.drop_table("beta_survey_responses")
    op.drop_column("user_profiles", "shared_contact_channels")
    op.drop_column("user_profiles", "arrival_situation")
