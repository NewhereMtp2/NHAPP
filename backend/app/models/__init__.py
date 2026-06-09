"""ORM models.

Import every model module here so that `Base.metadata` is fully populated for Alembic
autogeneration. Models are added day by day (J2: identity/tenancy, J3: events, ...).
"""

from __future__ import annotations

from app.db.base import Base
from app.models.category import Category, UserCategoryPreference
from app.models.city import City
from app.models.organization import Organization, OrganizationMember, Partner
from app.models.user import User, UserProfile, UserRole

__all__ = [
    "Base",
    "Category",
    "City",
    "Organization",
    "OrganizationMember",
    "Partner",
    "User",
    "UserCategoryPreference",
    "UserProfile",
    "UserRole",
]
