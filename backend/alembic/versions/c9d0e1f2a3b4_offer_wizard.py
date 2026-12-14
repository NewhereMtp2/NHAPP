"""offer_wizard: one creation path for every kind of partner offer (ADR-102)

Partner legal form + VAT regime, per-offer kind/payment/VAT/attestation, course fields, multiple
event tariffs, indicative price range, and server-side wizard drafts.

Revision ID: c9d0e1f2a3b4
Revises: b8c9d0e1f2a3
"""

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "c9d0e1f2a3b4"
down_revision = "b8c9d0e1f2a3"
branch_labels = None
depends_on = None


def _offerish(table: str) -> None:
    op.add_column(table, sa.Column("kind", sa.String(), nullable=True))
    op.add_column(table, sa.Column("payment_mode", sa.String(), nullable=True))
    op.add_column(table, sa.Column("vat_rate", sa.String(), nullable=True))
    op.add_column(table, sa.Column("attested_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column(
        table,
        sa.Column("details", postgresql.JSONB(), server_default="{}", nullable=False),
    )


def upgrade() -> None:
    op.add_column("partners", sa.Column("legal_form", sa.String(), nullable=True))
    op.add_column("partners", sa.Column("vat_regime", sa.String(), nullable=True))
    _offerish("offers")
    _offerish("events")
    op.add_column("offers", sa.Column("price_max_cents", sa.Integer(), nullable=True))
    op.create_table(
        "event_tariffs",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("event_id", sa.Uuid(), sa.ForeignKey("events.id"), nullable=False, index=True),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("price_cents", sa.Integer(), nullable=False),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ends_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("sort_order", sa.Integer(), server_default="0", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_table(
        "offer_drafts",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("city_id", sa.Uuid(), sa.ForeignKey("cities.id"), nullable=False, index=True),
        sa.Column("partner_id", sa.Uuid(), sa.ForeignKey("partners.id"), nullable=True, index=True),
        sa.Column("author_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False, index=True),
        sa.Column("state", postgresql.JSONB(), server_default="{}", nullable=False),
        sa.Column("status", sa.String(), server_default="draft", nullable=False),
        sa.Column("result_type", sa.String(), nullable=True),
        sa.Column("result_id", sa.Uuid(), nullable=True),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("offer_drafts")
    op.drop_table("event_tariffs")
    op.drop_column("offers", "price_max_cents")
    for table in ("events", "offers"):
        for col in ("details", "attested_at", "vat_rate", "payment_mode", "kind"):
            op.drop_column(table, col)
    op.drop_column("partners", "vat_regime")
    op.drop_column("partners", "legal_form")
