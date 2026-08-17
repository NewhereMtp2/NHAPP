"""event.previous_slug + re-slug titles whose accents were dropped

Accented letters used to be deleted rather than transliterated, so
"Discovery Day - Saint Guilhem le Désert" became `…-le-d-sert` (ADR-078). This adds the
fallback column and rewrites the affected slugs, keeping the old one reachable.

Revision ID: a1b2c3d4e5f9
Revises: f2b3c4d5e6a8
"""

from __future__ import annotations

import re
import unicodedata

import sqlalchemy as sa
from alembic import op

revision: str = "a1b2c3d4e5f9"
down_revision: str | None = "f2b3c4d5e6a8"
branch_labels = None
depends_on = None


def _slugify(title: str) -> str:
    """Mirror of app.services.events._slugify — inlined so the migration stays reproducible
    even if the service changes later."""
    decomposed = unicodedata.normalize("NFKD", title.lower())
    ascii_only = decomposed.encode("ascii", "ignore").decode("ascii")
    return re.sub(r"[^a-z0-9]+", "-", ascii_only).strip("-") or "event"


def upgrade() -> None:
    op.add_column("events", sa.Column("previous_slug", sa.String(), nullable=True))
    op.create_index("ix_events_previous_slug", "events", ["previous_slug"])

    conn = op.get_bind()
    rows = conn.execute(sa.text("SELECT id, title, slug FROM events")).fetchall()
    taken = {row.slug for row in rows}
    for row in rows:
        wanted = _slugify(row.title)
        if wanted == row.slug:
            continue
        candidate, n = wanted, 1
        while candidate in taken:
            n += 1
            candidate = f"{wanted}-{n}"
        taken.discard(row.slug)
        taken.add(candidate)
        conn.execute(
            sa.text("UPDATE events SET slug = :new, previous_slug = :old WHERE id = :id"),
            {"new": candidate, "old": row.slug, "id": row.id},
        )


def downgrade() -> None:
    # Restore whatever slug the row answered to before, then drop the column.
    conn = op.get_bind()
    conn.execute(
        sa.text("UPDATE events SET slug = previous_slug WHERE previous_slug IS NOT NULL")
    )
    op.drop_index("ix_events_previous_slug", table_name="events")
    op.drop_column("events", "previous_slug")
