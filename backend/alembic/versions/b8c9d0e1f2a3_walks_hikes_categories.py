"""walks_hikes_categories: add « Balades » and « Randonnées » to the taxonomy (ADR-101)

Revision ID: b8c9d0e1f2a3
Revises: a7b8c9d0e1f2
"""

import sqlalchemy as sa

from alembic import op

revision = "b8c9d0e1f2a3"
down_revision = "a7b8c9d0e1f2"
branch_labels = None
depends_on = None

_NEW = (("walks", "Balades", 4), ("hikes", "Randonnées", 5))


def upgrade() -> None:
    conn = op.get_bind()
    # Make room after « Plein air » (sort_order 3), mirroring app/db/seed.py CATEGORY_SEED.
    conn.execute(sa.text("UPDATE categories SET sort_order = sort_order + 2 WHERE sort_order >= 4"))
    for slug, label, order in _NEW:
        conn.execute(
            sa.text(
                "INSERT INTO categories (id, slug, label, is_active, sort_order) "
                "VALUES (gen_random_uuid(), :slug, :label, true, :order) "
                "ON CONFLICT (slug) DO NOTHING"
            ),
            {"slug": slug, "label": label, "order": order},
        )


def downgrade() -> None:
    conn = op.get_bind()
    conn.execute(sa.text("DELETE FROM categories WHERE slug IN ('walks', 'hikes')"))
    conn.execute(sa.text("UPDATE categories SET sort_order = sort_order - 2 WHERE sort_order >= 6"))
