"""user_profiles arrival referential (ADR-091): arrival_month, situations, districts,
priority_needs, answer_sources, onboarding_completed_at

Revision ID: b7c1d2e3f4a5
Revises: a90b1e7a5c01
Create Date: 2026-11-30 16:00:00.000000
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "b7c1d2e3f4a5"
down_revision: str | None = "a90b1e7a5c01"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_ARRAYS = ("situations", "districts", "priority_needs")


def upgrade() -> None:
    op.add_column("user_profiles", sa.Column("arrival_month", sa.Date(), nullable=True))
    for col in _ARRAYS:
        op.add_column(
            "user_profiles",
            sa.Column(col, postgresql.ARRAY(sa.String()), nullable=False, server_default="{}"),
        )
    op.add_column(
        "user_profiles",
        sa.Column("districts_skipped", sa.Boolean(), nullable=False, server_default="false"),
    )
    op.add_column(
        "user_profiles",
        sa.Column(
            "answer_sources",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default="{}",
        ),
    )
    op.add_column(
        "user_profiles",
        sa.Column("onboarding_completed_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    for col in (
        "onboarding_completed_at",
        "answer_sources",
        "districts_skipped",
        *_ARRAYS,
        "arrival_month",
    ):
        op.drop_column("user_profiles", col)
