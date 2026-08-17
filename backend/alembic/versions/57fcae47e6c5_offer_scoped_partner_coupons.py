"""offer-scoped partner coupons (ADR-085)

A partner can issue a coupon for one of their own services & produits; redeeming the offer with
that code consumes it, which is what makes the benefit limited.

Revision ID: 57fcae47e6c5
Revises: e5f6a7b8c9dd
Create Date: 2026-08-17 23:43:26.519753
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "57fcae47e6c5"
down_revision: str | None = "e5f6a7b8c9dd"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("promo_codes", sa.Column("offer_id", sa.Uuid(), nullable=True))
    op.create_foreign_key(
        "promo_codes_offer_id_fkey", "promo_codes", "offers", ["offer_id"], ["id"]
    )
    op.add_column(
        "promo_code_redemptions", sa.Column("offer_redemption_id", sa.Uuid(), nullable=True)
    )
    op.create_foreign_key(
        "promo_code_redemptions_offer_redemption_id_fkey",
        "promo_code_redemptions",
        "offer_redemptions",
        ["offer_redemption_id"],
        ["id"],
    )


def downgrade() -> None:
    op.drop_constraint(
        "promo_code_redemptions_offer_redemption_id_fkey",
        "promo_code_redemptions",
        type_="foreignkey",
    )
    op.drop_column("promo_code_redemptions", "offer_redemption_id")
    op.drop_constraint("promo_codes_offer_id_fkey", "promo_codes", type_="foreignkey")
    op.drop_column("promo_codes", "offer_id")
