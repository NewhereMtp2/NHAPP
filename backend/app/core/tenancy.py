"""The active-city tenancy seam (ADR-013/057).

City is the tenant. At launch there is a single active city, hidden from the UI; users,
partners and content auto-assign to it. This module is the ONE place that answers "which city
is this deployment serving right now?".

Resolution today is config-based (`active_city_slug`). LATER, per-domain tenancy will resolve
the city from the request host (a future `cities.domain` column) — only the body of
`resolve_current_city` changes; every caller stays identical because routes depend on
`get_current_city` and services call `resolve_current_city(db)` directly.
"""

from __future__ import annotations

from fastapi import Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import problem
from app.db.session import get_db
from app.models.city import City


def resolve_current_city(db: Session) -> City:
    """THE single active city for this deployment.

    1. `active_city_slug` set → that city (must exist and be active).
    2. otherwise → the only `is_active` city (dev/test convenience; errors on 0 or >1).

    Not cached: reads the DB so the active city can change without a restart. The lookup is a
    single indexed query on a tiny, near-static table; add an in-process host/slug cache only if
    profiling ever shows it (never the JWT — the tenant follows the host, not the user).
    """
    slug = get_settings().active_city_slug.strip()
    if slug:
        city = db.execute(
            select(City).where(City.slug == slug, City.is_active.is_(True))
        ).scalar_one_or_none()
        if city is None:
            raise problem(
                "no_active_city",
                f"Configured active city '{slug}' not found or inactive.",
            )
        return city

    active = list(db.execute(select(City).where(City.is_active.is_(True))).scalars())
    if len(active) == 1:
        return active[0]
    raise problem(
        "no_active_city",
        "active_city_slug is unset and there is not exactly one active city.",
    )


def get_current_city(db: Session = Depends(get_db)) -> City:
    """FastAPI dependency wrapper around `resolve_current_city` (for routes)."""
    return resolve_current_city(db)
