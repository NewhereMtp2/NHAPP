"""Admin activity feed (ADR-068): coarse, human-readable business events, derived on read."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel


class ActivityItem(BaseModel):
    # type ∈ subscription_started | free_registration | paid_order | event_approved | offer_created
    # | partner_onboarded | match_intent_declared | match_formed | offer_redeemed | account_deleted
    # | user_reported | scrape_started | scrape_finished | admin_action (services/activity.py).
    type: str
    at: datetime
    summary: str  # FR one-liner for the admin feed
    actor: str | None = None  # email / display name (e.g. the anonymous buyer's email)
    meta: dict = {}
