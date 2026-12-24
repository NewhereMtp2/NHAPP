"""Event endpoints: list (published, city-scoped), detail, create/update (admin/partner)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, nulls_last, select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, get_current_user
from app.core.analytics import track
from app.core.authz import filter_by_city, require_roles
from app.core.errors import problem
from app.db.session import get_db
from app.models.category import Category
from app.models.embedding import IndexedEntity
from app.models.event import Event, EventCategory, EventOccurrence
from app.models.payment import EventOrder
from app.providers.vectors import VectorIndex, get_vector_index
from app.schemas.event import (
    AdminEventOrder,
    DuplicateRequest,
    EventCreate,
    EventDetail,
    EventPage,
    EventSummary,
    EventTranslation,
    EventTranslations,
    EventTranslationUpdate,
    EventUpdate,
    RefundRequest,
)
from app.schemas.moderation import ModerationReject
from app.services.events import (
    approve_event,
    archive_event,
    authorize_event_edit,
    build_detail,
    build_summary,
    create_event,
    delete_event,
    duplicate_event,
    list_event_orders,
    reject_event,
    update_event,
)
from app.services.images import cover_urls
from app.services.partner_visibility import partner_hidden, partner_shown
from app.services.refunds import refund_order_by_id
from app.services.translations import TARGET_LOCALES as SUPPORTED_LOCALES
from app.services.translations import get_entity_translations, set_human_translation

router = APIRouter(tags=["events"])

_EDITOR_ROLES = ("admin", "super_admin", "partner_admin", "partner_member")


@router.get("/events", response_model=list[EventSummary])
def list_events(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    status: str | None = Query(default=None),
    category: str | None = Query(default=None),
    start_after: datetime | None = Query(default=None),
    is_free: bool | None = Query(default=None),
    partner_id: uuid.UUID | None = Query(default=None),
    first_party: bool = Query(default=False),
    include_past: bool = Query(default=False),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> list[EventSummary]:
    """The member catalogue: published events that still have a date ahead, soonest first
    (ADR-078). `include_past=true` opts back into the whole catalogue (the back-office and the
    "past events" tab); `status` is honoured for staff and switches to the editorial view."""
    now = datetime.now(UTC)
    # The next still-scheduled occurrence after now — the date the catalogue is keyed on. Same
    # predicate as build_summary's `next_occurrence_start`, so a listed event always renders a
    # date (a cancelled-only future occurrence would otherwise show "no date left").
    next_start = (
        select(func.min(EventOccurrence.start_at))
        .where(
            EventOccurrence.event_id == Event.id,
            EventOccurrence.start_at >= now,
            EventOccurrence.status == "scheduled",
        )
        .correlate(Event)
        .scalar_subquery()
    )

    stmt = filter_by_city(select(Event), Event, current_user)
    if is_free is not None:
        stmt = stmt.where(Event.is_free.is_(is_free))
    if partner_id is not None:  # a partner's published events (their profile page)
        stmt = stmt.where(Event.partner_id == partner_id)
    if first_party:  # NewHere-published events (the brand page)
        stmt = stmt.where(Event.partner_id.is_(None))

    is_staff = current_user.has_role(*_EDITOR_ROLES)
    if is_staff and status:
        stmt = stmt.where(Event.status == status)
    else:
        # The member catalogue is the member catalogue whoever is signed in: a staff account
        # browsing /app must see exactly what a member sees, or the surface can't be tested.
        # Editorial views ask for what they want by name (`status=`), they don't get it by role.
        stmt = stmt.where(Event.status == "published", partner_shown(Event.partner_id))

    if category:
        stmt = (
            stmt.join(EventCategory, EventCategory.event_id == Event.id)
            .join(Category, Category.id == EventCategory.category_id)
            .where(Category.slug == category)
        )
    if start_after:
        stmt = stmt.where(next_start >= start_after)
    if not include_past:
        # No date left = the event is over. It stays reachable by slug and in the back-office,
        # but it never lands in Discover again (ADR-078).
        stmt = stmt.where(next_start.is_not(None))

    # Soonest first — a catalogue of dated things reads chronologically. Featured still hoists
    # (ADR-048, an explicit editorial lever); `created_at` only breaks ties between events
    # sharing a date, and carries the dateless tail when `include_past` is on.
    stmt = (
        stmt.add_columns(next_start.label("next_start"))  # DISTINCT needs the sort key selected
        .distinct()
        .order_by(
            Event.is_featured.desc(),
            nulls_last(next_start.asc()),
            Event.created_at.desc(),
        )
        .limit(limit)
        .offset(offset)  # member finder pages through the catalog (ADR-074)
    )
    events = list(db.execute(stmt).scalars())
    covers = cover_urls(db, "event", [e.id for e in events])
    summaries = [build_summary(db, e) for e in events]
    for s in summaries:
        s.cover_url = covers.get(s.id)
    return summaries


@router.get("/admin/events", response_model=EventPage)
def admin_list_events(
    current_user: CurrentUser = Depends(require_roles("admin", "super_admin")),
    db: Session = Depends(get_db),
    status: str | None = Query(default=None),
    origin: str | None = Query(default=None),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> EventPage:
    """Offset-paginated, city-scoped admin event list (ADR-064). `origin` filters by provenance:
    `internal` (NewHere hand-made) | `scraped` (ingested, ADR-036) | `partner` (a partner owns it);
    None = all. Partner events are now visible here (the surface no longer forces first-party).

    Archived events are excluded unless asked for by name (`status=archived`): "Tous" is the working
    list, and an archived event is withdrawn content that would otherwise pile up in it forever
    (client feedback 2026-07-25). They stay reachable through the dedicated tab."""
    base = filter_by_city(select(Event), Event, current_user)
    base = base.where(Event.status == status) if status else base.where(Event.status != "archived")
    if origin == "internal":
        base = base.where(Event.partner_id.is_(None), Event.source_type == "manual")
    elif origin == "scraped":
        base = base.where(Event.source_type == "scraper")
    elif origin == "partner":
        base = base.where(Event.partner_id.is_not(None))

    total = db.execute(select(func.count()).select_from(base.subquery())).scalar_one()
    stmt = (
        base.order_by(Event.is_featured.desc(), Event.created_at.desc()).limit(limit).offset(offset)
    )
    events = list(db.execute(stmt).scalars())
    covers = cover_urls(db, "event", [e.id for e in events])
    indexed = set(
        db.execute(
            select(IndexedEntity.entity_id).where(
                IndexedEntity.entity_type == "event",
                IndexedEntity.entity_id.in_([e.id for e in events]),
            )
        ).scalars()
    )
    summaries = [build_summary(db, e) for e in events]
    for s in summaries:
        s.cover_url = covers.get(s.id)
        s.embedded = s.id in indexed
    return EventPage(items=summaries, total=total, limit=limit, offset=offset)


@router.get("/events/{slug}", response_model=EventDetail)
def get_event(
    slug: str,
    locale: str | None = None,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> EventDetail:
    event = db.execute(select(Event).where(Event.slug == slug)).scalar_one_or_none()
    if event is None:
        # A link shared before the event was re-slugged still resolves (ADR-078).
        event = (
            db.execute(
                select(Event).where(Event.previous_slug == slug).order_by(Event.created_at.desc())
            )
            .scalars()
            .first()
        )
    visible_city = event is not None and (
        current_user.can_access_all_cities or event.city_id in current_user.allowed_city_ids
    )
    is_staff = current_user.has_role(*_EDITOR_ROLES)
    if event is None or not visible_city or (event.status != "published" and not is_staff):
        raise problem("event_not_found")
    if not is_staff and partner_hidden(db, event.partner_id):
        raise problem("event_not_found")
    # Content locale: an explicit ?locale= (creator preview / language switch, ADR-022) overrides
    # the viewer's own locale (members read in their language).
    shown = locale if locale in SUPPORTED_LOCALES else current_user.locale
    return build_detail(db, event, upcoming_only=not is_staff, locale=shown)


@router.post("/events", response_model=EventDetail, status_code=201)
def post_event(
    body: EventCreate,
    current_user: CurrentUser = Depends(require_roles(*_EDITOR_ROLES)),
    db: Session = Depends(get_db),
    index: VectorIndex = Depends(get_vector_index),
) -> EventDetail:
    event = create_event(db, current_user, body, index=index)
    track("event_created", {"event_id": str(event.id)})
    return build_detail(db, event, upcoming_only=False)


@router.patch("/events/{event_id}", response_model=EventDetail)
def patch_event(
    event_id: uuid.UUID,
    body: EventUpdate,
    current_user: CurrentUser = Depends(require_roles(*_EDITOR_ROLES)),
    db: Session = Depends(get_db),
    index: VectorIndex = Depends(get_vector_index),
) -> EventDetail:
    event = update_event(db, current_user, event_id, body, index=index)
    return build_detail(db, event, upcoming_only=False)


@router.delete("/events/{event_id}", status_code=204)
def delete_event_endpoint(
    event_id: uuid.UUID,
    current_user: CurrentUser = Depends(require_roles(*_EDITOR_ROLES)),
    db: Session = Depends(get_db),
) -> None:
    """Delete an event with no registrations (owner or admin); otherwise archive it (ADR-073)."""
    delete_event(db, current_user, event_id)
    track("event_deleted", {"event_id": str(event_id)})


@router.post("/events/{event_id}/duplicate", response_model=EventDetail, status_code=201)
def duplicate_event_endpoint(
    event_id: uuid.UUID,
    body: DuplicateRequest | None = None,
    current_user: CurrentUser = Depends(require_roles(*_EDITOR_ROLES)),
    db: Session = Depends(get_db),
) -> EventDetail:
    """Copy an event into a new draft — same content, nothing that would make it live (ADR-086)."""
    copy = duplicate_event(db, current_user, event_id, title=(body.title if body else None))
    track("event_duplicated", {"event_id": str(event_id), "copy_id": str(copy.id)})
    return build_detail(db, copy, upcoming_only=False)


@router.post("/events/{event_id}/archive", response_model=EventDetail)
def archive_event_endpoint(
    event_id: uuid.UUID,
    current_user: CurrentUser = Depends(require_roles(*_EDITOR_ROLES)),
    db: Session = Depends(get_db),
) -> EventDetail:
    """Archive an event: hide it + cancel/refund every date; a partner archiving a paid event
    alerts NewHere (ADR-073)."""
    result = archive_event(db, current_user, event_id)
    track("event_archived", {"event_id": str(event_id), "refunds": len(result["refunds"])})
    event = db.get(Event, event_id)
    assert event is not None
    return build_detail(db, event, upcoming_only=False)


@router.get("/admin/events/{event_id}/orders", response_model=list[AdminEventOrder])
def admin_event_orders(
    event_id: uuid.UUID,
    current_user: CurrentUser = Depends(require_roles("admin", "super_admin")),
    db: Session = Depends(get_db),
) -> list[AdminEventOrder]:
    """Paid/refunded orders of an event with Stripe references — who to refund (ADR-073)."""
    return [AdminEventOrder(**o) for o in list_event_orders(db, current_user, event_id)]


@router.post("/admin/orders/{order_id}/refund", response_model=AdminEventOrder)
def refund_order_endpoint(
    order_id: uuid.UUID,
    body: RefundRequest | None = None,
    current_user: CurrentUser = Depends(require_roles("admin", "super_admin")),
    db: Session = Depends(get_db),
) -> AdminEventOrder:
    """Refund one ticket order for real, through the payment provider, and free its seat
    (ADR-088). Admin-only: the money sits on NewHere's account, not the partner's."""
    refund_order_by_id(
        db,
        current_user,
        order_id,
        reason=(body.reason if body else None),
        partner_caused=bool(body and body.partner_caused),
    )
    track("order_refunded", {"order_id": str(order_id)})
    order = db.get(EventOrder, order_id)
    assert order is not None
    occ = db.get(EventOccurrence, order.occurrence_id)
    assert occ is not None
    return AdminEventOrder(
        order_id=order.id,
        occurrence_id=order.occurrence_id,
        start_at=occ.start_at,
        holder_name=order.holder_name,
        email=order.email,
        amount_cents=order.amount_cents,
        currency=order.currency,
        status=order.status,
        stripe_checkout_session_id=order.stripe_checkout_session_id,
        stripe_payment_intent_id=order.stripe_payment_intent_id,
        stripe_refund_id=order.stripe_refund_id,
        refunded_at=order.refunded_at,
    )


@router.post("/admin/events/{event_id}/approve", response_model=EventDetail)
def approve_event_endpoint(
    event_id: uuid.UUID,
    current_user: CurrentUser = Depends(require_roles("admin", "super_admin")),
    db: Session = Depends(get_db),
    index: VectorIndex = Depends(get_vector_index),
) -> EventDetail:
    """Admin approves a partner event awaiting review → published (ADR-072)."""
    event = approve_event(db, current_user, event_id, index=index)
    track("event_approved", {"event_id": str(event_id)})
    return build_detail(db, event, upcoming_only=False)


@router.post("/admin/events/{event_id}/reject", response_model=EventDetail)
def reject_event_endpoint(
    event_id: uuid.UUID,
    body: ModerationReject,
    current_user: CurrentUser = Depends(require_roles("admin", "super_admin")),
    db: Session = Depends(get_db),
) -> EventDetail:
    """Admin rejects a partner event awaiting review, with a reason for the partner (ADR-072)."""
    event = reject_event(db, current_user, event_id, body.reason)
    track("event_rejected", {"event_id": str(event_id)})
    return build_detail(db, event, upcoming_only=False)


_TRANSLATABLE = ["title", "description"]


def _load_editable_event(db: Session, current_user: CurrentUser, event_id: uuid.UUID) -> Event:
    event = db.get(Event, event_id)
    if event is None:
        raise problem("event_not_found")
    authorize_event_edit(db, current_user, event)
    return event


@router.get("/events/{event_id}/translations", response_model=EventTranslations)
def get_event_translations(
    event_id: uuid.UUID,
    current_user: CurrentUser = Depends(require_roles(*_EDITOR_ROLES)),
    db: Session = Depends(get_db),
) -> EventTranslations:
    """The stored title/description translations of an event, for the per-language editor.
    Lets an admin/partner review and correct the LLM output (ADR-022)."""
    event = _load_editable_event(db, current_user, event_id)
    rows = get_entity_translations(db, "event", event.id, _TRANSLATABLE)
    return EventTranslations(
        source_locale=event.source_locale,
        source_title=event.title,
        source_description=event.description,
        items=[
            EventTranslation(field=r.field, locale=r.locale, text=r.text, source=r.source)
            for r in rows
        ],
    )


@router.put("/events/{event_id}/translations", response_model=EventTranslations)
def put_event_translations(
    event_id: uuid.UUID,
    body: EventTranslationUpdate,
    current_user: CurrentUser = Depends(require_roles(*_EDITOR_ROLES)),
    db: Session = Depends(get_db),
) -> EventTranslations:
    """Save a curated (human) translation of the title and/or description for one locale; it then
    survives source edits and LLM re-runs (ADR-022)."""
    event = _load_editable_event(db, current_user, event_id)
    if body.locale not in SUPPORTED_LOCALES or body.locale == event.source_locale:
        raise problem("invalid_locale")
    if body.title is not None:
        set_human_translation(db, "event", event.id, "title", body.locale, body.title)
    if body.description is not None:
        set_human_translation(db, "event", event.id, "description", body.locale, body.description)
    rows = get_entity_translations(db, "event", event.id, _TRANSLATABLE)
    return EventTranslations(
        source_locale=event.source_locale,
        source_title=event.title,
        source_description=event.description,
        items=[
            EventTranslation(field=r.field, locale=r.locale, text=r.text, source=r.source)
            for r in rows
        ],
    )
