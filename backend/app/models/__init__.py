"""ORM models.

Import every model module here so that `Base.metadata` is fully populated for Alembic
autogeneration. Models are added day by day (J2: identity/tenancy, J3: events, ...).
"""

from __future__ import annotations

from app.db.base import Base

__all__ = ["Base"]
