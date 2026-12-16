"""ORM models.

Import every model module here so that `Base.metadata` is fully populated for Alembic
autogeneration. Models are added day by day (J2: identity/tenancy, J3: events, ...).
"""

from __future__ import annotations

from app.db.base import Base
from app.models.audit import AdminAuditLog
from app.models.category import Category, UserCategoryPreference
from app.models.city import City
from app.models.embedding import EmbeddingJob, IndexedEntity
from app.models.event import Event, EventCategory, EventOccurrence, EventTariff, Image
from app.models.invitation import PartnerInvitation
from app.models.job_log import JobLog
from app.models.journey import JourneyMessage
from app.models.legal import LegalAcceptance, LegalDocument, PartnerDocument
from app.models.match import Match, MatchAccessToken, MatchIntent
from app.models.moderation import UserBlock, UserReport
from app.models.notification import (
    MessageTemplate,
    Notification,
    NotificationDelivery,
    NotificationPreference,
)
from app.models.offer import Offer, OfferBroadcast, OfferDraft, OfferRedemption
from app.models.organization import Organization, OrganizationMember, Partner
from app.models.participant import EventParticipant, EventWaitlistEntry
from app.models.payment import EventOrder, PartnerInvoice, PartnerPayout, PaymentEvent
from app.models.promo import PromoCode, PromoCodeRedemption
from app.models.source import ScrapedEvent, Source
from app.models.subscription import Subscription, SubscriptionEvent
from app.models.translation import ContentTranslation
from app.models.user import BetaSurveyResponse, PurchaseLinkCode, User, UserProfile, UserRole

__all__ = [
    "AdminAuditLog",
    "Base",
    "Category",
    "City",
    "ContentTranslation",
    "EmbeddingJob",
    "Event",
    "EventCategory",
    "EventOccurrence",
    "EventOrder",
    "EventParticipant",
    "EventTariff",
    "EventWaitlistEntry",
    "Image",
    "IndexedEntity",
    "JobLog",
    "JourneyMessage",
    "LegalAcceptance",
    "LegalDocument",
    "Match",
    "MatchAccessToken",
    "MatchIntent",
    "MessageTemplate",
    "Notification",
    "NotificationDelivery",
    "NotificationPreference",
    "Offer",
    "OfferDraft",
    "OfferBroadcast",
    "OfferRedemption",
    "Organization",
    "OrganizationMember",
    "Partner",
    "PartnerDocument",
    "PartnerInvitation",
    "PartnerInvoice",
    "PartnerPayout",
    "PaymentEvent",
    "PromoCode",
    "PromoCodeRedemption",
    "ScrapedEvent",
    "Source",
    "Subscription",
    "SubscriptionEvent",
    "User",
    "UserBlock",
    "UserCategoryPreference",
    "UserReport",
    "UserProfile",
    "PurchaseLinkCode",
    "BetaSurveyResponse",
    "UserRole",
]
