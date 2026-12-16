"""Monthly commission invoices issued by Stripe (ADR-109): partner billing identity, fee split on
orders, partner_invoices.

Revision ID: c5d6e7f8a9b0
Revises: b4c5d6e7f8a9
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "c5d6e7f8a9b0"
down_revision = "b4c5d6e7f8a9"
branch_labels = None
depends_on = None

_PARTNER = (
    "billing_name",
    "billing_address_line1",
    "billing_postal_code",
    "billing_city",
    "billing_country",
    "siren",
    "vat_number",
    "stripe_customer_id",
)
UUID = postgresql.UUID(as_uuid=True)


def upgrade() -> None:
    for name in _PARTNER:
        op.add_column("partners", sa.Column(name, sa.String(), nullable=True))
    op.create_table(
        "partner_invoices",
        sa.Column("id", UUID, primary_key=True),
        sa.Column("partner_id", UUID, sa.ForeignKey("partners.id"), nullable=False),
        sa.Column("city_id", UUID, sa.ForeignKey("cities.id"), nullable=False),
        sa.Column("kind", sa.String(), nullable=False),
        sa.Column("period", sa.String(), nullable=False),
        sa.Column("stripe_invoice_id", sa.String(), nullable=True),
        sa.Column("stripe_credit_note_id", sa.String(), nullable=True),
        sa.Column("number", sa.String(), nullable=True),
        sa.Column("commission_cents", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("payment_fee_cents", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("total_cents", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("currency", sa.String(), nullable=False, server_default="eur"),
        sa.Column("order_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("pdf_url", sa.String(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_partner_invoices_partner_id", "partner_invoices", ["partner_id"])
    op.create_index("ix_partner_invoices_city_id", "partner_invoices", ["city_id"])
    for name in ("commission_cents", "payment_fee_cents"):
        op.add_column("event_orders", sa.Column(name, sa.Integer(), nullable=True))
    op.add_column("event_orders", sa.Column("paid_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column(
        "event_orders",
        sa.Column("commission_invoice_id", UUID, sa.ForeignKey("partner_invoices.id"), nullable=True),
    )
    op.add_column(
        "event_orders",
        sa.Column("commission_credit_note_id", UUID, sa.ForeignKey("partner_invoices.id"), nullable=True),
    )
    op.create_index("ix_event_orders_commission_invoice_id", "event_orders", ["commission_invoice_id"])
    # Orders paid before this column existed: their creation time stands in.
    op.execute("UPDATE event_orders SET paid_at = created_at WHERE status IN ('paid', 'refunded')")


def downgrade() -> None:
    op.drop_index("ix_event_orders_commission_invoice_id", "event_orders")
    for name in ("commission_credit_note_id", "commission_invoice_id", "paid_at", "payment_fee_cents", "commission_cents"):
        op.drop_column("event_orders", name)
    op.drop_table("partner_invoices")
    for name in _PARTNER:
        op.drop_column("partners", name)
