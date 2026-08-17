"""partners: keywords, extra social channels, and their own terms

Nat's partner requests (ADR-085): keywords for discovery, TikTok/YouTube/WhatsApp alongside the
first three networks, and the partner's own T&Cs shown on their events and offers.

Revision ID: d4e5f6a7b8cc
Revises: c3d4e5f6a7bb
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "d4e5f6a7b8cc"
down_revision: str | None = "c3d4e5f6a7bb"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("partners", sa.Column("tiktok", sa.String(), nullable=True))
    op.add_column("partners", sa.Column("youtube", sa.String(), nullable=True))
    op.add_column("partners", sa.Column("whatsapp", sa.String(), nullable=True))
    op.add_column(
        "partners",
        sa.Column(
            "keywords",
            postgresql.ARRAY(sa.String()),
            nullable=False,
            server_default="{}",
        ),
    )
    op.add_column("partners", sa.Column("terms", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("partners", "terms")
    op.drop_column("partners", "keywords")
    op.drop_column("partners", "whatsapp")
    op.drop_column("partners", "youtube")
    op.drop_column("partners", "tiktok")
