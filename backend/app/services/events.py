"""Event definition lifecycle: create (with categories + generated occurrences),
update, list and detail. City-scoped and partner-ownership aware (ADR-013/014/031).
"""

from __future__ import annotations

import re
import unicodedata
import uuid
from datetime import UTC, datetime

from sqlalchemy import delete as sa_delete
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.authz import assert_can_set_privileged, assert_same_city
from app.core.errors import problem
from app.core.logging import get_logger
from app.core.tenancy import resolve_current_city
from app.models.category import Category
from app.models.event import EVENT_STATUSES, Event, EventCategory, EventOccurrence, Image
from app.models.organization import OrganizationMember, Partner
from app.models.participant import EventParticipant
from app.providers.vectors import VectorIndex
from app.schemas.event import (
    DocumentLink,
    EventCategoryResponse,
    EventCreate,
    EventDetail,
    EventSummary,
    EventUpdate,
    ImageResponse,
    OccurrenceEdit,
    OccurrenceResponse,
    TariffResponse,
)
from app.services.audit import record_audit
from app.services.capacity import is_sold_out, seats_remaining
from app.services.content_moderation import (
    is_content_admin,
    resolve_create_status,
    resolve_update_status,
)
from app.services.occurrences import (
    RECURRENCE_TYPES,
    generate_occurrence_starts,
    new_checkin_code,
)
from app.services.pricing import facial_price_cents, member_price_cents
from app.services.publisher import resolve_publisher
from app.services.translations import localized_fields, regenerate_translations
from app.workers.embedding import index_event_best_effort

logger = get_logger("app.events")


MAX_TAGS, MAX_TAG_LENGTH = 10, 30


def normalize_tags(tags: list[str]) -> list[str]:
    """Organiser keywords beyond the controlled categories (ADR-101): trimmed, lower-cased,
    deduplicated, a leading '#' dropped; at most 10 of 30 characters."""
    out: list[str] = []
    for raw in tags:
        tag = " ".join(raw.strip().lstrip("#").split()).lower()
        if not tag:
            continue
        if len(tag) > MAX_TAG_LENGTH:
            raise problem("invalid_tag", "Keywords are 30 characters max.")
        if tag not in out:
            out.append(tag)
    if len(out) > MAX_TAGS:
        raise problem("invalid_tag", "At most 10 keywords.")
    return out


def _slugify(title: str) -> str:
    """URL slug for an event title. Accents are transliterated, never dropped: stripping them
    turned "Saint-Guilhem-le-Désert" into `saint-guilhem-le-d-sert`, which reads as a broken
    link when a member shares it and loses the keyword for search engines (ADR-078)."""
    decomposed = unicodedata.normalize("NFKD", title.lower())
    ascii_only = decomposed.encode("ascii", "ignore").decode("ascii")
    base = re.sub(r"[^a-z0-9]+", "-", ascii_only).strip("-")
    return base or "event"


def _unique_slug(db: Session, title: str) -> str:
    base = _slugify(title)
    slug = base
    n = 1
    while db.execute(select(Event.id).where(Event.slug == slug)).first() is not None:
        n += 1
        slug = f"{base}-{n}"
    return slug


def _resolve_categories(db: Session, slugs: list[str], primary: str | None) -> list[Category]:
    wanted = list(dict.fromkeys(slugs))
    if not wanted:
        raise problem("invalid_category", "At least one category is required.")
    cats = {
        c.slug: c for c in db.execute(select(Category).where(Category.slug.in_(wanted))).scalars()
    }
    unknown = [s for s in wanted if s not in cats]
    if unknown:
        raise problem("invalid_category", f"Unknown category slugs: {', '.join(unknown)}")
    if primary is not None and primary not in cats:
        raise problem("invalid_category", "primary_category_slug not in list.")
    return [cats[s] for s in wanted]


def _check_partner(
    db: Session, current_user: CurrentUser, partner_id: uuid.UUID | None
) -> Partner | None:
    """A partner_admin may only create/edit events for a partner they belong to.
    Returns the partner for partner-users (None for platform admins)."""
    if current_user.has_role("admin", "super_admin"):
        return None
    if not current_user.has_role("partner_admin", "partner_member"):
        raise problem("forbidden")
    if partner_id is None:
        raise problem("partner_required")
    partner = db.get(Partner, partner_id)
    if partner is None:
        raise problem("partner_not_found")
    member = db.execute(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == partner.organization_id,
            OrganizationMember.user_id == current_user.id,
        )
    ).scalar_one_or_none()
    if member is None:
        raise problem("forbidden", "Not a member of this partner.")
    if partner.status in ("suspended", "archived"):
        raise problem("partner_suspended")
    return partner


def _authorize_event_city(
    db: Session, current_user: CurrentUser, city_id: uuid.UUID, partner_id: uuid.UUID | None
) -> None:
    """City authorization. Platform admins are limited to their granted city
    (assert_same_city). For a partner the city is governed by the partner's own city, not the
    user's home city — so we only require the event city to match the partner's city."""
    partner = _check_partner(db, current_user, partner_id)
    if partner is None:  # platform admin
        assert_same_city(current_user, city_id)
    elif partner.city_id != city_id:
        raise problem("city_mismatch")


def authorize_event_edit(db: Session, current_user: CurrentUser, event: Event) -> None:
    """Can the user edit this event (its images, etc.)? Same rule as create/update ownership."""
    _authorize_event_city(db, current_user, event.city_id, event.partner_id)


def is_registerable(event: Event) -> bool:
    """Only events NewHere runs — first-party or partner — grant admission here.

    An ingested event (ADR-036) is a catalog pointer to someone else's page: NewHere holds no
    seats for it, takes no money for it and cannot check anyone in. Attendance would be fiction,
    so registration and checkout are refused and the member is sent to `source_url`.
    """
    return event.source_type != "scraper"


def assert_registerable(event: Event) -> None:
    if not is_registerable(event):
        raise problem("event_not_registerable")


def create_event(
    db: Session,
    current_user: CurrentUser,
    body: EventCreate,
    index: VectorIndex | None = None,
) -> Event:
    # City resolution (ADR-013/057): a partner event derives its city from the partner; a
    # platform-admin event defaults to the active city when omitted. _check_partner also does the
    # membership authorization (raises forbidden if the user can't act for this partner).
    partner = _check_partner(db, current_user, body.partner_id)
    if partner is not None:
        city_id = partner.city_id
    else:
        city_id = body.city_id or resolve_current_city(db).id
        assert_same_city(current_user, city_id)
    # Occurrence dates (ADR-031): an explicit list of arbitrary dates (custom, stored as
    # non-recurring so the horizon job leaves it alone), or a single start + recurrence preset.
    if body.occurrences:
        occ_specs = sorted(((o.start_at, o.end_at) for o in body.occurrences), key=lambda p: p[0])
        recurrence_type, recurrence_until = "none", None
    else:
        if body.recurrence_type not in RECURRENCE_TYPES:
            raise problem("invalid_recurrence")
        assert body.start_at is not None  # guaranteed by the EventCreate validator
        occ_specs = [
            (start, body.end_at)
            for start in generate_occurrence_starts(
                body.start_at, body.recurrence_type, body.recurrence_until
            )
        ]
        recurrence_type, recurrence_until = body.recurrence_type, body.recurrence_until

    cats = _resolve_categories(db, body.category_slugs, body.primary_category_slug)
    primary_slug = body.primary_category_slug or body.category_slugs[0]
    if body.is_featured:
        assert_can_set_privileged(current_user)

    # Partner content goes through review before it can be published (ADR-072).
    if body.status not in EVENT_STATUSES:
        raise problem("invalid_status", "Unknown event status.")
    status = resolve_create_status(current_user, body.status)

    event = Event(
        city_id=city_id,
        partner_id=body.partner_id,
        title=body.title,
        slug=_unique_slug(db, body.title),
        description=body.description,
        languages=body.languages,
        tags=normalize_tags(body.tags),
        venue_name=body.venue_name,
        address=body.address,
        latitude=body.latitude,
        longitude=body.longitude,
        is_free=body.is_free,
        price_cents=body.price_cents,
        presale_price_cents=body.presale_price_cents,
        presale_until=body.presale_until,
        member_discount_pct=body.member_discount_pct,
        currency=body.currency,
        recurrence_type=recurrence_type,
        recurrence_until=recurrence_until,
        status=status,
        is_featured=body.is_featured,
        source_type="manual",
        published_at=datetime.now(UTC) if status == "published" else None,
    )
    db.add(event)
    db.flush()

    for cat in cats:
        db.add(
            EventCategory(
                event_id=event.id, category_id=cat.id, is_primary=(cat.slug == primary_slug)
            )
        )

    for start, end in occ_specs:
        db.add(
            EventOccurrence(
                event_id=event.id,
                start_at=start,
                end_at=end,
                capacity=body.capacity,
                checkin_code=new_checkin_code(),
                status="scheduled",
            )
        )
    db.flush()
    regenerate_translations(
        db,
        "event",
        event.id,
        {"title": event.title, "description": event.description or ""},
        event.source_locale,
    )
    # An admin can create an event straight as published — index it now so it's discoverable
    # immediately, not only after the batch worker runs (ADR-074).
    if event.status == "published":
        index_event_best_effort(db, index, event)
    logger.info(
        "event_created",
        extra={
            "extra_fields": {
                "event_id": str(event.id),
                "slug": event.slug,
                "status": event.status,
                "partner_id": str(event.partner_id) if event.partner_id else None,
                "city_id": str(event.city_id),
            }
        },
    )
    return event


def duplicate_event(
    db: Session,
    current_user: CurrentUser,
    event_id: uuid.UUID,
    *,
    title: str | None = None,
) -> Event:
    """Copy an event into a fresh **draft** (ADR-086).

    Partners run the same evening every month with one line changed; re-typing the description,
    the categories and the photos each time is where content stops being kept up to date. The
    copy never inherits anything that would make it live or privileged: it is a draft, unfeatured,
    with no publication date and no moderation history — only the editorial work is copied.
    Occurrences come along so the ≥1-occurrence invariant holds (ADR-031); the point of the copy
    is usually to move them.
    """
    source = db.get(Event, event_id)
    if source is None:
        raise problem("event_not_found")
    authorize_event_edit(db, current_user, source)

    new_title = (title or f"{source.title} (copie)").strip() or source.title
    event = Event(
        city_id=source.city_id,
        partner_id=source.partner_id,
        title=new_title,
        slug=_unique_slug(db, new_title),
        description=source.description,
        source_locale=source.source_locale,
        languages=list(source.languages or []),
        venue_name=source.venue_name,
        address=source.address,
        latitude=source.latitude,
        longitude=source.longitude,
        is_free=source.is_free,
        price_cents=source.price_cents,
        presale_price_cents=source.presale_price_cents,
        presale_until=source.presale_until,
        member_discount_pct=source.member_discount_pct,
        currency=source.currency,
        recurrence_type="none",
        status="draft",
        # A duplicate is hand-made from now on, whatever the original came from (ADR-036): it must
        # not claim a source URL it does not answer to.
        source_type="manual",
        tags=list(source.tags or []),
    )
    db.add(event)
    db.flush()

    for link in db.execute(
        select(EventCategory).where(EventCategory.event_id == source.id)
    ).scalars():
        db.add(
            EventCategory(
                event_id=event.id, category_id=link.category_id, is_primary=link.is_primary
            )
        )
    for occ in db.execute(
        select(EventOccurrence).where(EventOccurrence.event_id == source.id)
    ).scalars():
        db.add(
            EventOccurrence(
                event_id=event.id,
                start_at=occ.start_at,
                end_at=occ.end_at,
                capacity=occ.capacity,
                checkin_code=new_checkin_code(),  # never share a check-in code between events
                status="scheduled",
            )
        )
    # Image rows point at the same stored objects; deleting one only drops its row (see
    # `delete_image`), so the original's gallery is never emptied by tidying up a copy.
    for img in db.execute(
        select(Image)
        .where(Image.entity_type == "event", Image.entity_id == source.id)
        .order_by(Image.sort_order, Image.created_at)
    ).scalars():
        db.add(
            Image(
                entity_type="event",
                entity_id=event.id,
                url=img.url,
                is_cover=img.is_cover,
                sort_order=img.sort_order,
                is_external=img.is_external,
            )
        )
    db.flush()
    regenerate_translations(
        db,
        "event",
        event.id,
        {"title": event.title, "description": event.description or ""},
        event.source_locale,
    )
    logger.info(
        "event_duplicated",
        extra={"extra_fields": {"source_id": str(source.id), "event_id": str(event.id)}},
    )
    return event


def update_event(
    db: Session,
    current_user: CurrentUser,
    event_id: uuid.UUID,
    body: EventUpdate,
    index: VectorIndex | None = None,
):
    event = db.get(Event, event_id)
    if event is None:
        raise problem("event_not_found")
    _authorize_event_city(db, current_user, event.city_id, event.partner_id)

    retranslate: dict[str, str] = {}
    for field in (
        "title",
        "description",
        "venue_name",
        "address",
        "is_free",
        "price_cents",
        "presale_price_cents",
        "presale_until",
        "member_discount_pct",
        "currency",
        "languages",
    ):
        value = getattr(body, field)
        if value is not None:
            if field in ("title", "description") and value != getattr(event, field):
                retranslate[field] = value or ""
            setattr(event, field, value)
    if body.tags is not None:
        event.tags = normalize_tags(body.tags)
    if body.clear_presale:  # an omitted field means "unchanged", so clearing is explicit
        event.presale_price_cents = None
        event.presale_until = None

    # Resolve the target status through the review gate (ADR-072): a partner can't self-publish,
    # and a partner editing a published event re-queues it for review.
    if body.status is not None and body.status not in EVENT_STATUSES:
        raise problem("invalid_status", "Unknown event status.")
    new_status = resolve_update_status(current_user, event.status, body.status)
    if new_status != event.status:
        if new_status == "published" and event.published_at is None:
            event.published_at = datetime.now(UTC)
        if new_status in ("pending_review", "published"):
            event.moderation_note = None  # clear a stale rejection reason on resubmit/approve
        event.status = new_status

    if body.is_featured is not None:
        assert_can_set_privileged(current_user)
        event.is_featured = body.is_featured

    if body.category_slugs is not None:
        cats = _resolve_categories(db, body.category_slugs, body.primary_category_slug)
        primary_slug = body.primary_category_slug or body.category_slugs[0]
        db.query(EventCategory).filter(EventCategory.event_id == event.id).delete(
            synchronize_session=False
        )
        for cat in cats:
            db.add(
                EventCategory(
                    event_id=event.id, category_id=cat.id, is_primary=(cat.slug == primary_slug)
                )
            )

    if body.occurrences is not None:
        _reconcile_occurrences(db, event, body.occurrences)

    db.flush()
    if retranslate:
        # Source content changed → invalidate & regenerate the affected translations (ADR-022).
        regenerate_translations(db, "event", event.id, retranslate, event.source_locale)
    # Keep the Qdrant index in step with a published event: (re)index on transition to published and
    # refresh the payload (occurrence dates, categories, languages) on any published edit (ADR-074).
    if event.status == "published":
        index_event_best_effort(db, index, event)
    logger.info(
        "event_updated",
        extra={"extra_fields": {"event_id": str(event.id), "status": event.status}},
    )
    return event


def _load_reviewable_event(db: Session, current_user: CurrentUser, event_id: uuid.UUID) -> Event:
    if not is_content_admin(current_user):
        raise problem("forbidden")
    event = db.get(Event, event_id)
    if event is None:
        raise problem("event_not_found")
    _authorize_event_city(db, current_user, event.city_id, event.partner_id)
    if event.status != "pending_review":
        raise problem("invalid_status", "Event is not awaiting review.")
    return event


def approve_event(
    db: Session,
    current_user: CurrentUser,
    event_id: uuid.UUID,
    index: VectorIndex | None = None,
) -> Event:
    """Admin approves a partner event (pending_review → published) + notifies (ADR-072)."""
    event = _load_reviewable_event(db, current_user, event_id)
    from app.services.stripe_connect import require_payments_ready

    require_payments_ready(db, event)
    event.status = "published"
    event.moderation_note = None
    if event.published_at is None:
        event.published_at = datetime.now(UTC)
    db.flush()
    # Approval is the moment a partner event goes live → index it now so members can discover it
    # immediately, without waiting for the batch embedding worker (ADR-074).
    index_event_best_effort(db, index, event)
    _notify_partner_decision(db, event.partner_id, "event", event.title, approved=True)
    logger.info("event_approved", extra={"extra_fields": {"event_id": str(event.id)}})
    return event


def reject_event(db: Session, current_user: CurrentUser, event_id: uuid.UUID, reason: str) -> Event:
    """Admin rejects a partner event with a reason: pending_review → rejected (ADR-072)."""
    event = _load_reviewable_event(db, current_user, event_id)
    event.status = "rejected"
    event.moderation_note = reason
    db.flush()
    _notify_partner_decision(
        db, event.partner_id, "event", event.title, approved=False, reason=reason
    )
    logger.info("event_rejected", extra={"extra_fields": {"event_id": str(event.id)}})
    return event


def _notify_partner_decision(
    db: Session,
    partner_id: uuid.UUID | None,
    kind: str,
    title: str,
    *,
    approved: bool,
    reason: str | None = None,
) -> None:
    if partner_id is None:
        return  # first-party content isn't moderated, so it's never approved/rejected
    from app.services.notifications import notify_partner_content_decision

    notify_partner_content_decision(
        db, partner_id=partner_id, kind=kind, title=title, approved=approved, reason=reason
    )


def _event_participant_count(db: Session, event_id: uuid.UUID) -> int:
    return int(
        db.execute(
            select(func.count())
            .select_from(EventParticipant)
            .join(EventOccurrence, EventOccurrence.id == EventParticipant.occurrence_id)
            .where(EventOccurrence.event_id == event_id)
        ).scalar_one()
    )


def delete_event(db: Session, current_user: CurrentUser, event_id: uuid.UUID) -> None:
    """Hard-delete an event and its dependents — only if nobody ever registered (ADR-073).

    The "I made a mistake, nobody saw it" path. If anyone registered, the caller must archive
    instead (which refunds). Blocks when a promo code is attached (archive instead).
    """
    from app.models.embedding import IndexedEntity
    from app.models.promo import PromoCode
    from app.models.source import ScrapedEvent
    from app.models.translation import ContentTranslation

    event = db.get(Event, event_id)
    if event is None:
        raise problem("event_not_found")
    authorize_event_edit(db, current_user, event)
    if _event_participant_count(db, event_id) > 0:
        raise problem("event_has_participants")
    if db.execute(
        select(func.count()).select_from(PromoCode).where(PromoCode.event_id == event_id)
    ).scalar_one():
        raise problem("event_has_participants", "Archive this event instead (it has promo codes).")

    # An approved scraped event may be linked from scraped_events rows — null those links.
    db.execute(
        update(ScrapedEvent)
        .where(ScrapedEvent.candidate_event_id == event_id)
        .values(candidate_event_id=None)
    )
    db.execute(
        update(ScrapedEvent)
        .where(ScrapedEvent.duplicate_of_event_id == event_id)
        .values(duplicate_of_event_id=None)
    )
    # Content dependents (no participants ⇒ no orders/matches on the occurrences).
    db.execute(
        sa_delete(ContentTranslation).where(
            ContentTranslation.entity_type == "event", ContentTranslation.entity_id == event_id
        )
    )
    db.execute(sa_delete(Image).where(Image.entity_type == "event", Image.entity_id == event_id))
    db.execute(
        sa_delete(IndexedEntity).where(
            IndexedEntity.entity_type == "event", IndexedEntity.entity_id == event_id
        )
    )
    db.query(EventCategory).filter(EventCategory.event_id == event_id).delete(
        synchronize_session=False
    )
    db.query(EventOccurrence).filter(EventOccurrence.event_id == event_id).delete(
        synchronize_session=False
    )
    db.delete(event)
    db.flush()
    record_audit(
        db,
        admin_user_id=current_user.id,
        action="delete_event",
        entity_type="event",
        entity_id=event_id,
        meta={
            "title": event.title,
            "partner_id": str(event.partner_id) if event.partner_id else None,
        },
    )
    logger.info("event_deleted", extra={"extra_fields": {"event_id": str(event_id)}})


def list_event_orders(db: Session, current_user: CurrentUser, event_id: uuid.UUID) -> list[dict]:
    """Paid/refunded ticket orders for an event, with attendee + Stripe references, so NewHere can
    see who to refund on an archived paid event (ADR-073). Admin-only; Stripe refs never go to a
    partner."""
    if not is_content_admin(current_user):
        raise problem("forbidden")
    event = db.get(Event, event_id)
    if event is None:
        raise problem("event_not_found")
    _authorize_event_city(db, current_user, event.city_id, event.partner_id)
    return list_event_orders_unchecked(db, event_id)


def list_event_orders_unchecked(db: Session, event_id: uuid.UUID) -> list[dict]:
    """Same read model, without the authorization check — for server-side callers that have no
    acting user, like the admin refund-recap email (ADR-076). Never expose this on a route."""
    from app.models.payment import EventOrder

    rows = db.execute(
        select(EventOrder, EventOccurrence.start_at)
        .join(EventOccurrence, EventOccurrence.id == EventOrder.occurrence_id)
        .where(
            EventOccurrence.event_id == event_id,
            EventOrder.status.in_(("paid", "refunded")),
        )
        .order_by(EventOccurrence.start_at)
    ).all()
    return [
        {
            "order_id": o.id,
            "occurrence_id": o.occurrence_id,
            "start_at": start_at,
            "holder_name": o.holder_name,
            "email": o.email,
            "amount_cents": o.amount_cents,
            "currency": o.currency,
            "status": o.status,
            "stripe_checkout_session_id": o.stripe_checkout_session_id,
            "stripe_payment_intent_id": o.stripe_payment_intent_id,
            "stripe_refund_id": o.stripe_refund_id,
            "refunded_at": o.refunded_at,
        }
        for o, start_at in rows
    ]


def archive_event(db: Session, current_user: CurrentUser, event_id: uuid.UUID) -> dict:
    """Archive an event: hide it (status=archived) and cancel every scheduled occurrence, which
    refunds paid holders and notifies registrants (ADR-073). If a partner archives a paid event,
    NewHere admins are emailed so they action the Stripe refunds."""
    from app.services.occurrences import _cancel_and_refund_occurrence

    event = db.get(Event, event_id)
    if event is None:
        raise problem("event_not_found")
    authorize_event_edit(db, current_user, event)
    if event.status == "archived":
        raise problem("invalid_status", "Event is already archived.")

    occurrences = list(
        db.execute(
            select(EventOccurrence).where(
                EventOccurrence.event_id == event_id, EventOccurrence.status == "scheduled"
            )
        ).scalars()
    )
    refunds: list = []
    notified = 0
    # A partner archiving its own event caused the refunds: New Here keeps its fee (ADR-107).
    partner_caused = not is_content_admin(current_user)
    for occ in occurrences:
        r, n = _cancel_and_refund_occurrence(db, event, occ, partner_caused=partner_caused)
        refunds.extend(r)
        notified += n

    event.status = "archived"
    db.flush()
    record_audit(
        db,
        admin_user_id=current_user.id,
        action="archive_event",
        entity_type="event",
        entity_id=event_id,
        meta={"refunds": refunds, "notified": notified},
    )

    # Any archive of a PAID event → NewHere gets the refund recap in writing, with a Stripe link
    # per attendee (ADR-076). Previously only a *partner* archive notified, so an admin archiving
    # the event had the list once in the HTTP response and nowhere else.
    if refunds:
        from app.services.notifications import notify_newhere_refunds_needed

        notify_newhere_refunds_needed(db, event=event, refunds=refunds)
    logger.info(
        "event_archived",
        extra={"extra_fields": {"event_id": str(event_id), "refunds": len(refunds)}},
    )
    return {"status": "archived", "refunds": refunds, "notified": notified}


# ---- read models -----------------------------------------------------------


def _category_responses(db: Session, event_id: uuid.UUID) -> list[EventCategoryResponse]:
    rows = db.execute(
        select(Category.slug, Category.label, EventCategory.is_primary)
        .join(EventCategory, EventCategory.category_id == Category.id)
        .where(EventCategory.event_id == event_id)
        .order_by(EventCategory.is_primary.desc(), Category.slug)
    ).all()
    return [EventCategoryResponse(slug=s, label=label, is_primary=p) for s, label, p in rows]


def _primary_slug(db: Session, event_id: uuid.UUID) -> str | None:
    row = db.execute(
        select(Category.slug)
        .join(EventCategory, EventCategory.category_id == Category.id)
        .where(EventCategory.event_id == event_id, EventCategory.is_primary.is_(True))
    ).first()
    return row[0] if row else None


def _occurrence_responses(
    db: Session, event_id: uuid.UUID, *, upcoming_only: bool
) -> list[OccurrenceResponse]:
    stmt = select(EventOccurrence).where(EventOccurrence.event_id == event_id)
    if upcoming_only:
        stmt = stmt.where(EventOccurrence.start_at >= datetime.now(UTC))
    stmt = stmt.order_by(EventOccurrence.start_at)
    out = []
    for occ in db.execute(stmt).scalars():
        out.append(
            OccurrenceResponse(
                id=occ.id,
                start_at=occ.start_at,
                end_at=occ.end_at,
                capacity=occ.capacity,
                seats_remaining=seats_remaining(db, occ),
                is_sold_out=is_sold_out(db, occ),
                status=occ.status,
                participant_count=_registered_count(db, occ.id),
            )
        )
    return out


def _registered_count(db: Session, occurrence_id: uuid.UUID) -> int:
    """Registered (non-cancelled) participants on an occurrence — mirrors cancel_occurrence."""
    return db.execute(
        select(func.count())
        .select_from(EventParticipant)
        .where(
            EventParticipant.occurrence_id == occurrence_id,
            EventParticipant.status == "registered",
        )
    ).scalar_one()


def _reconcile_occurrences(db: Session, event: Event, desired: list[OccurrenceEdit]) -> None:
    """Add/remove occurrences for an edit (ADR-031). Reconciled by id: ids present are kept, new
    (id-less) specs are added, existing occurrences omitted are removed — but only when they have
    no registered participants (else 409; the organizer must use the cancel-occurrence flow). The
    event must keep at least one occurrence."""
    existing = {
        o.id: o
        for o in db.execute(
            select(EventOccurrence).where(EventOccurrence.event_id == event.id)
        ).scalars()
    }
    desired_ids = {o.id for o in desired if o.id is not None}
    kept = desired_ids & set(existing)
    to_add = [o for o in desired if o.id is None]
    if len(kept) + len(to_add) == 0:
        raise problem("event_requires_occurrence")

    for occ_id, occ in existing.items():
        if occ_id in desired_ids:
            continue  # kept untouched (no time edit via this path)
        if _registered_count(db, occ_id) > 0:
            raise problem("occurrence_has_participants", occurrence_id=str(occ_id))
        db.delete(occ)

    for spec in to_add:
        if spec.start_at is None:
            raise problem("validation_error", detail="A new occurrence needs a start date.")
        db.add(
            EventOccurrence(
                event_id=event.id,
                start_at=spec.start_at,
                end_at=spec.end_at,
                capacity=None,
                checkin_code=new_checkin_code(),
                status="scheduled",
            )
        )


def build_detail(
    db: Session, event: Event, *, upcoming_only: bool = True, locale: str | None = None
) -> EventDetail:
    images = db.execute(
        select(Image)
        .where(Image.entity_type == "event", Image.entity_id == event.id)
        .order_by(Image.sort_order)
    ).scalars()
    # Render title/description in `locale` when asked (ADR-022), falling back to the source text.
    fields = localized_fields(
        db,
        "event",
        event.id,
        {"title": event.title, "description": event.description},
        event.source_locale,
        locale,
    )
    display_locale = locale or event.source_locale
    return EventDetail(
        id=event.id,
        slug=event.slug,
        title=fields["title"] or event.title,
        description=fields["description"],
        city_id=event.city_id,
        partner_id=event.partner_id,
        source_locale=event.source_locale,
        display_locale=display_locale,
        languages=list(event.languages or []),
        tags=list(event.tags or []),
        kind=event.kind,
        payment_mode=event.payment_mode,
        tariffs=_tariff_responses(event),
        current_tariff_name=_open_tariff_name(event),
        details=dict(event.details or {}),
        documents=_document_links(db, event.partner_id, event_id=event.id),
        venue_name=event.venue_name,
        address=event.address,
        is_free=event.is_free,
        price_cents=event.price_cents,
        effective_price_cents=facial_price_cents(event),
        presale_price_cents=event.presale_price_cents,
        presale_until=event.presale_until,
        member_discount_pct=event.member_discount_pct,
        member_price_cents=member_price_cents(event),
        currency=event.currency,
        recurrence_type=event.recurrence_type,
        status=event.status,
        moderation_note=event.moderation_note,
        is_featured=event.is_featured,
        publisher=resolve_publisher(db, event.partner_id),
        source_type=event.source_type,
        source_url=event.source_url,
        categories=_category_responses(db, event.id),
        images=[
            ImageResponse(
                id=i.id,
                url=i.url,
                is_cover=i.is_cover,
                sort_order=i.sort_order,
                is_external=i.is_external,
            )
            for i in images
        ],
        occurrences=_occurrence_responses(db, event.id, upcoming_only=upcoming_only),
    )


def _document_links(db: Session, partner_id, **target) -> list[DocumentLink]:  # type: ignore[no-untyped-def]
    from app.services.legal import documents_for

    return [
        DocumentLink(kind=d.kind, title=d.title, url=d.url)
        for d in documents_for(db, partner_id, **target)
    ]


def _open_tariff_name(event: Event) -> str | None:
    from app.services.pricing import open_tariff

    tariff = open_tariff(event)
    return tariff.name if tariff else None


def _tariff_responses(event: Event) -> list[TariffResponse]:
    from app.services.pricing import open_tariff

    current = open_tariff(event)
    return [
        TariffResponse(
            name=t.name,
            price_cents=t.price_cents,
            starts_at=t.starts_at,
            ends_at=t.ends_at,
            is_open=current is not None and t.id == current.id,
        )
        for t in event.tariffs or []
    ]


def build_summary(db: Session, event: Event) -> EventSummary:
    next_occ = db.execute(
        select(EventOccurrence.start_at)
        .where(
            EventOccurrence.event_id == event.id,
            EventOccurrence.start_at >= datetime.now(UTC),
            EventOccurrence.status == "scheduled",
        )
        .order_by(EventOccurrence.start_at)
        .limit(1)
    ).scalar_one_or_none()
    return EventSummary(
        id=event.id,
        slug=event.slug,
        title=event.title,
        city_id=event.city_id,
        status=event.status,
        moderation_note=event.moderation_note,
        is_free=event.is_free,
        price_cents=event.price_cents,
        effective_price_cents=facial_price_cents(event),
        presale_price_cents=event.presale_price_cents,
        presale_until=event.presale_until,
        member_discount_pct=event.member_discount_pct,
        member_price_cents=member_price_cents(event),
        payment_mode=event.payment_mode,
        current_tariff_name=_open_tariff_name(event),
        primary_category_slug=_primary_slug(db, event.id),
        next_occurrence_start=next_occ,
        publisher=resolve_publisher(db, event.partner_id),
        is_featured=event.is_featured,
        source_type=event.source_type,
        source_url=event.source_url,
    )
