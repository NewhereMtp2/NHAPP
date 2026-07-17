"""Shared partner-content review gate for events and offers (ADR-072).

Publishing is a privilege of NewHere admins; a partner actor can only save a draft or submit for
review, and editing a live item re-queues it. Events and offers share this logic so they behave
identically — the only per-domain differences (status vocabularies, the models) stay in their own
services.
"""

from __future__ import annotations

from app.api.deps import CurrentUser


def is_content_admin(current_user: CurrentUser) -> bool:
    """NewHere staff who may publish/approve directly (first-party is trusted, ADR-048)."""
    return current_user.has_role("admin", "super_admin")


def resolve_create_status(current_user: CurrentUser, requested: str) -> str:
    """The status a create() should persist. Admins get what they ask for; a partner can only
    save a `draft` — anything else (a `published`/`pending_review` submit) becomes `pending_review`,
    never live without review."""
    if is_content_admin(current_user):
        return requested
    return "draft" if requested == "draft" else "pending_review"


def resolve_update_status(current_user: CurrentUser, current: str, requested: str | None) -> str:
    """The status an update() should persist.

    - Admin: honor an explicit request, else leave the status untouched.
    - Partner with an explicit request: clamp to draft/pending_review (never self-publish).
    - Partner editing fields with no status change: a live (published) item drops back to
      pending_review so approved content isn't silently mutated; other states are left as-is.
    """
    if is_content_admin(current_user):
        return requested if requested is not None else current
    if requested is not None:
        return "pending_review" if requested != "draft" else "draft"
    return "pending_review" if current == "published" else current
