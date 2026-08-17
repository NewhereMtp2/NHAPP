from __future__ import annotations

import uuid

from pydantic import BaseModel


class PublisherInfo(BaseModel):
    """Display identity of whoever published an event/offer (ADR-048).

    Resolved from the owning partner, or from the NewHere brand when the row is first-party
    (partner_id NULL). The frontend renders both cases identically (name + logo) and links to
    the publisher's profile page.
    """

    name: str
    logo_url: str | None = None
    website_url: str | None = None
    is_first_party: bool = False
    partner_id: uuid.UUID | None = None  # set for a partner; None = NewHere brand (links the badge)
    languages: list[str] = []  # partner's spoken languages, shown on its events (empty for NewHere)
    # Public contact for questions about an event (ADR-084); empty when the publisher chose not
    # to give one. Never a team member's account email.
    contact_email: str | None = None
    contact_phone: str | None = None
    # The partner's own terms, surfaced on their events and offers (ADR-085): the contract with
    # the attendee is theirs, and a member should be able to read it before paying.
    terms: str | None = None
    keywords: list[str] = []
