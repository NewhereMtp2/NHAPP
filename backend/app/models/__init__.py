"""ORM models.

Import every model module here so that `Base.metadata` is fully populated for Alembic
autogeneration. Models are added day by day (J2: identity/tenancy, J3: events, ...).
"""

from __future__ import annotations

from app.db.base import Base
from app.models.category import Category, UserCategoryPreference
from app.models.city import City
from app.models.event import Event, EventCategory, EventOccurrence, Image
from app.models.organization import Organization, OrganizationMember, Partner
from app.models.payment import EventOrder, EventTicket, PaymentEvent
from app.models.promo import PromoCode, PromoCodeRedemption
from app.models.registration import EventRegistration
from app.models.source import ScrapedEvent, Source
from app.models.subscription import Subscription, SubscriptionEvent
from app.models.user import User, UserProfile, UserRole

__all__ = [
    "Base",
    "Category",
    "City",
    "Event",
    "EventCategory",
    "EventOccurrence",
    "EventOrder",
    "EventRegistration",
    "EventTicket",
    "Image",
    "Organization",
    "OrganizationMember",
    "Partner",
    "PaymentEvent",
    "PromoCode",
    "PromoCodeRedemption",
    "ScrapedEvent",
    "Source",
    "Subscription",
    "SubscriptionEvent",
    "User",
    "UserCategoryPreference",
    "UserProfile",
    "UserRole",
]
