"""Read-only DTOs for the admin back-office (ADR-055). All figures are computed on the fly from
Postgres and bounded to the admin's accessible cities; no separate analytics store."""

from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel


class AdminMetrics(BaseModel):
    # Members & subscriptions
    members_total: int
    members_with_city: int
    members_new_30d: int
    subs_active: int
    subs_active_monthly: int
    subs_active_semiannual: int
    # Ticket revenue (real €; subscription prices are config-stub so we report counts, not MRR)
    ticket_revenue_cents_total: int
    ticket_revenue_cents_30d: int
    # Events
    events_published: int
    occurrences_upcoming: int
    registrations_total: int
    attended_total: int
    occurrences_sold_out: int
    # Offers
    offers_published: int
    offer_redemptions_total: int
    # Matching
    match_intents_total: int
    matches_total: int
    # Pipeline / ops
    ingestion_pending: int
    ingestion_duplicates: int
    reports_open: int
    notifications_sent_30d: int
    notifications_failed_30d: int


class AdminUserRow(BaseModel):
    id: uuid.UUID
    email: str
    display_name: str
    city_id: uuid.UUID | None
    city_name: str | None
    plan: str | None
    subscription_status: str | None
    registrations_count: int
    roles: list[str]


class AdminAuditRow(BaseModel):
    id: uuid.UUID
    admin_email: str | None
    action: str
    entity_type: str
    entity_id: uuid.UUID | None
    summary: str
    created_at: datetime


class SubPlanStatusCount(BaseModel):
    plan: str
    status: str
    count: int


class PaymentSummary(BaseModel):
    orders_paid: int
    gross_cents: int
    refunded_cents: int
    net_cents: int
    gross_cents_30d: int
    subscriptions: list[SubPlanStatusCount]


class EventRevenueRow(BaseModel):
    occurrence_id: uuid.UUID
    event_title: str
    start_at: datetime
    orders_paid: int
    tickets_paid: int
    tickets_refunded: int
    gross_cents: int
    refunded_cents: int
    net_cents: int
    currency: str


class SubscriptionRow(BaseModel):
    user_id: uuid.UUID
    email: str
    plan: str
    status: str
    current_period_end: datetime | None
    promo_code: str | None


class OccurrenceMatchStats(BaseModel):
    occurrence_id: uuid.UUID
    event_title: str
    start_at: datetime
    participants: int
    matchable: int
    intents: int
    matches: int
    conversion: float  # matches / participants
    # Post-event match-prompt observability (ADR-050): the prompt eligibility set is matchable AND
    # attended; `prompted` is how many of those already got the "you can match" email (prompted_at).
    matchable_attended: int
    prompted: int
    last_prompted_at: datetime | None = None
    is_past: bool  # occurrence has ended → manual prompt send is meaningful


class MemberMatchRow(BaseModel):
    match_id: uuid.UUID
    occurrence_id: uuid.UUID
    event_title: str
    a_name: str
    b_name: str
    a_is_account: bool
    b_is_account: bool
    # Admins see BOTH: each side's real choice (type_a/type_b) AND the type actually shown to
    # members (display_type = the shared type on a perfect agreement, else "friend"; ADR-024).
    type_a: str
    type_b: str
    display_type: str
    status: str
    matched_at: datetime
