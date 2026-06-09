"""Idempotent seed helpers for local/dev (ADR-019 taxonomy).

`seed_categories` is safe to run repeatedly (upsert by slug). The full dev seed
(city/users/partner) is added on top of this in a later increment.
"""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.category import Category

# Controlled taxonomy — stable slugs shared by events and user prefs.
CATEGORY_SEED: list[tuple[str, str]] = [
    ("concert", "Concert"),
    ("networking", "Networking"),
    ("sport", "Sport"),
    ("outdoor", "Plein air"),
    ("food", "Food & drink"),
    ("art", "Art & culture"),
    ("tech", "Tech"),
    ("lgbt", "LGBTQ+"),
    ("family", "Famille"),
    ("nightlife", "Nightlife"),
]


def seed_categories(db: Session) -> list[Category]:
    """Insert any missing categories; return the full active set in display order."""
    existing = {c.slug: c for c in db.execute(select(Category)).scalars()}
    for order, (slug, label) in enumerate(CATEGORY_SEED):
        cat = existing.get(slug)
        if cat is None:
            db.add(Category(slug=slug, label=label, sort_order=order, is_active=True))
        else:
            cat.label = label
            cat.sort_order = order
    db.flush()
    return list(db.execute(select(Category).order_by(Category.sort_order)).scalars())
