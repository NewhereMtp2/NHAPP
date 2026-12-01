"""porte B guest purchase: partner ref codes, guest consent/locale, waitlist (ADR-093)

Revision ID: d9e4f5a6b7c8
Revises: c8d2e3f4a5b6
Create Date: 2026-11-30 22:00:00.000000
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "d9e4f5a6b7c8"
down_revision: str | None = "c8d2e3f4a5b6"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_GUEST_TABLES = ("event_orders", "event_participants")


def upgrade() -> None:
    op.add_column("partners", sa.Column("ref_code", sa.String(), nullable=True))
    op.execute("UPDATE partners SET ref_code = substr(md5(random()::text || id::text), 1, 8)")
    op.alter_column("partners", "ref_code", nullable=False)
    op.create_unique_constraint("uq_partners_ref_code", "partners", ["ref_code"])

    for table in _GUEST_TABLES:
        op.add_column(
            table, sa.Column("locale", sa.String(), nullable=False, server_default="fr")
        )
        op.add_column(
            table,
            sa.Column("ref_partner_id", sa.Uuid(), sa.ForeignKey("partners.id"), nullable=True),
        )
        op.add_column(table, sa.Column("adult_confirmed_at", sa.DateTime(timezone=True)))
        op.add_column(table, sa.Column("terms_accepted_at", sa.DateTime(timezone=True)))

    op.add_column(
        "users",
        sa.Column("referral_partner_id", sa.Uuid(), sa.ForeignKey("partners.id"), nullable=True),
    )

    op.create_table(
        "event_waitlist",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "occurrence_id",
            sa.Uuid(),
            sa.ForeignKey("event_occurrences.id"),
            nullable=False,
            index=True,
        ),
        sa.Column("email", sa.String(), nullable=False),
        sa.Column("locale", sa.String(), nullable=False, server_default="fr"),
        sa.Column("ref_partner_id", sa.Uuid(), sa.ForeignKey("partners.id"), nullable=True),
        sa.Column("notified_at", sa.DateTime(timezone=True)),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.UniqueConstraint("occurrence_id", "email"),
    )


def downgrade() -> None:
    op.drop_table("event_waitlist")
    op.drop_column("users", "referral_partner_id")
    for table in _GUEST_TABLES:
        for col in ("terms_accepted_at", "adult_confirmed_at", "ref_partner_id", "locale"):
            op.drop_column(table, col)
    op.drop_constraint("uq_partners_ref_code", "partners", type_="unique")
    op.drop_column("partners", "ref_code")
