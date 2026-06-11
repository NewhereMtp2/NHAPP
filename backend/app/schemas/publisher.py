from __future__ import annotations

from pydantic import BaseModel


class PublisherInfo(BaseModel):
    """Display identity of whoever published an event/offer (ADR-048).

    Resolved from the owning partner, or from the NewHere brand when the row is first-party
    (partner_id NULL). The frontend renders both cases identically (name + logo).
    """

    name: str
    logo_url: str | None = None
    website_url: str | None = None
    is_first_party: bool = False
