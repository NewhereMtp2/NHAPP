"""Public (iframe) surface logic. Unauthenticated, anonymous only, never leaks app data
(ADR-017). Always facial price; orders/registrations carry user_id = null."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import problem
from app.core.logging import get_logger
from app.core.tenancy import resolve_current_city
from app.models.category import Category
from app.models.event import Event, EventCategory, EventOccurrence
from app.models.offer import Offer
from app.models.organization import Partner
from app.models.participant import EventParticipant
from app.models.payment import EventOrder
from app.schemas.public import (
    GuestOrderStatus,
    PublicCategory,
    PublicEventCard,
    PublicEventDetail,
    PublicEventPage,
    PublicOccurrence,
    PublicOfferCard,
    PublicOfferPage,
)
from app.services.capacity import is_sold_out, seats_remaining, seats_taken
from app.services.events import assert_registerable, is_registerable
from app.services.guest_purchase import account_for_email
from app.services.images import cover_urls
from app.services.partner_visibility import partner_hidden, partner_shown
from app.services.tickets import GuestCheckout

logger = get_logger("app.public")


def _load_published(db: Session, occurrence_id: uuid.UUID) -> tuple[EventOccurrence, Event]:
    occ = db.get(EventOccurrence, occurrence_id)
    if occ is None:
        raise problem("occurrence_not_found")
    event = db.get(Event, occ.event_id)
    if event is None or event.status != "published" or partner_hidden(db, event.partner_id):
        raise problem("occurrence_not_found")
    return occ, event


def _loc(db: Session, entity_type: str, row, lang: str | None) -> dict:
    """Title/description in the visitor's language (ADR-100), source text as fallback (ADR-022)."""
    from app.services.translations import localized_fields

    lang = lang if lang in ("fr", "en", "es") else None
    return localized_fields(
        db,
        entity_type,
        row.id,
        {"title": row.title, "description": row.description},
        row.source_locale,
        lang,
    )


def public_event_detail(db: Session, slug: str, lang: str | None = None) -> PublicEventDetail:
    event = db.execute(
        select(Event).where(
            Event.slug == slug, Event.status == "published", partner_shown(Event.partner_id)
        )
    ).scalar_one_or_none()
    if event is None:
        # Links live on the open web here (the WordPress embed), so an old slug must keep
        # resolving after a re-slug — a 404 on a shared link is the worst case (ADR-078).
        event = (
            db.execute(
                select(Event)
                .where(
                    Event.previous_slug == slug,
                    Event.status == "published",
                    partner_shown(Event.partner_id),
                )
                .order_by(Event.created_at.desc())
            )
            .scalars()
            .first()
        )
    if event is None:
        raise problem("event_not_found")
    partner = db.get(Partner, event.partner_id) if event.partner_id else None
    occs = db.execute(
        select(EventOccurrence)
        .where(
            EventOccurrence.event_id == event.id,
            EventOccurrence.start_at >= datetime.now(UTC),
            EventOccurrence.status == "scheduled",
        )
        .order_by(EventOccurrence.start_at)
    ).scalars()
    from app.services.legal import documents_for

    text = _loc(db, "event", event, lang)
    return PublicEventDetail(
        slug=event.slug,
        title=text["title"],
        cover_url=cover_urls(db, "event", [event.id]).get(event.id),
        description=text["description"],
        venue_name=event.venue_name,
        address=event.address,
        is_free=event.is_free,
        price_cents=event.price_cents,
        currency=event.currency,
        is_registerable=is_registerable(event),
        source_url=event.source_url,
        partner_name=partner.name if partner else None,
        partner_logo_url=partner.logo_url if partner else None,
        documents=[
            {"kind": d.kind, "title": d.title, "url": d.url}
            for d in documents_for(db, event.partner_id, event_id=event.id)
        ],
        occurrences=[
            PublicOccurrence(
                id=o.id,
                start_at=o.start_at,
                end_at=o.end_at,
                seats_remaining=seats_remaining(db, o),
                is_sold_out=is_sold_out(db, o),
                participant_count=seats_taken(db, o.id),
            )
            for o in occs
        ],
    )


def public_categories(db: Session) -> list[PublicCategory]:
    """The taxonomy, unauthenticated, purely so the embed can render its category filter. The
    app's own /categories requires a session (ADR-019)."""
    rows = db.execute(
        select(Category)
        .where(Category.is_active.is_(True))
        .order_by(Category.sort_order, Category.label)
    ).scalars()
    return [PublicCategory(slug=c.slug, label=c.label) for c in rows]


def public_event_list(
    db: Session,
    *,
    category: str | None = None,
    is_free: bool | None = None,
    q: str | None = None,
    limit: int = 12,
    offset: int = 0,
    lang: str | None = None,
) -> PublicEventPage:
    """Published, upcoming events of the active city, offset-paginated (ADR-077).

    Scoped to `resolve_current_city` because a public request carries no user to derive the tenant
    from (ADR-013/057). "Upcoming" means the event still has a scheduled future occurrence — a
    past-only event has nothing left to sell and would be dead weight in the embed."""
    city = resolve_current_city(db)
    now = datetime.now(UTC)
    upcoming = (
        select(EventOccurrence.event_id)
        .where(EventOccurrence.start_at >= now, EventOccurrence.status == "scheduled")
        .distinct()
    )
    base = select(Event).where(
        Event.city_id == city.id,
        Event.status == "published",
        partner_shown(Event.partner_id),
        Event.id.in_(upcoming),
    )
    if is_free is not None:
        base = base.where(Event.is_free.is_(is_free))
    if q and q.strip():
        base = base.where(Event.title.ilike(f"%{q.strip()}%"))
    if category:
        base = base.where(
            Event.id.in_(
                select(EventCategory.event_id)
                .join(Category, Category.id == EventCategory.category_id)
                .where(Category.slug == category)
            )
        )

    total = db.execute(select(func.count()).select_from(base.subquery())).scalar_one()
    # Chronological (ADR-100): the soonest next date first, then the latest.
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
    events = list(
        db.execute(
            base.order_by(next_start.asc(), Event.created_at.desc()).limit(limit).offset(offset)
        ).scalars()
    )
    texts = {e.id: _loc(db, "event", e, lang) for e in events}
    covers = cover_urls(db, "event", [e.id for e in events])
    return PublicEventPage(
        items=[
            PublicEventCard(
                slug=e.slug,
                title=texts[e.id]["title"],
                description=texts[e.id]["description"],
                cover_url=covers.get(e.id),
                venue_name=e.venue_name,
                primary_category_slug=_primary_category_slug(db, e.id),
                next_occurrence_start=_next_start(db, e.id, now),
                is_free=e.is_free,
                price_cents=e.price_cents,
                member_discount_pct=e.member_discount_pct,
                currency=e.currency,
                is_registerable=is_registerable(e),
                publisher_name=_publisher_name(db, e.partner_id),
            )
            for e in events
        ],
        total=total,
        limit=limit,
        offset=offset,
    )


def public_offer_list(
    db: Session,
    *,
    offer_type: str | None = None,
    q: str | None = None,
    limit: int = 12,
    offset: int = 0,
    lang: str | None = None,
) -> PublicOfferPage:
    """Published, in-window offers of the active city, offset-paginated (ADR-077). Same active
    window as the member list — published and between starts_at/ends_at, nulls open-ended."""
    city = resolve_current_city(db)
    now = datetime.now(UTC)
    base = select(Offer).where(
        Offer.city_id == city.id,
        Offer.status == "published",
        partner_shown(Offer.partner_id),
        (Offer.starts_at.is_(None)) | (Offer.starts_at <= now),
        (Offer.ends_at.is_(None)) | (Offer.ends_at >= now),
    )
    if offer_type:
        base = base.where(Offer.offer_type == offer_type)
    if q and q.strip():
        base = base.where(Offer.title.ilike(f"%{q.strip()}%"))

    total = db.execute(select(func.count()).select_from(base.subquery())).scalar_one()
    offers = list(
        db.execute(
            base.order_by(
                Offer.is_featured.desc(),
                Offer.partner_id.is_(None).desc(),
                Offer.created_at.desc(),
            )
            .limit(limit)
            .offset(offset)
        ).scalars()
    )
    covers = cover_urls(db, "offer", [o.id for o in offers])
    texts = {o.id: _loc(db, "offer", o, lang) for o in offers}
    return PublicOfferPage(
        items=[
            PublicOfferCard(
                id=o.id,
                title=texts[o.id]["title"],
                description=texts[o.id]["description"],
                cover_url=covers.get(o.id),
                offer_type=o.offer_type,
                price_cents=o.price_cents,
                price_max_cents=o.price_max_cents,
                payment_mode=o.payment_mode,
                discount_pct=o.discount_pct,
                gift_text=o.gift_text,
                affiliate_url=o.affiliate_url,
                ends_at=o.ends_at,
                publisher_name=_publisher_name(db, o.partner_id),
            )
            for o in offers
        ],
        total=total,
        limit=limit,
        offset=offset,
    )


def _next_start(db: Session, event_id: uuid.UUID, now: datetime) -> datetime | None:
    return db.execute(
        select(EventOccurrence.start_at)
        .where(
            EventOccurrence.event_id == event_id,
            EventOccurrence.start_at >= now,
            EventOccurrence.status == "scheduled",
        )
        .order_by(EventOccurrence.start_at)
        .limit(1)
    ).scalar_one_or_none()


def _primary_category_slug(db: Session, event_id: uuid.UUID) -> str | None:
    return db.execute(
        select(Category.slug)
        .join(EventCategory, EventCategory.category_id == Category.id)
        .where(EventCategory.event_id == event_id)
        .order_by(EventCategory.is_primary.desc())
        .limit(1)
    ).scalar_one_or_none()


def _publisher_name(db: Session, partner_id: uuid.UUID | None) -> str:
    """Partner name, or NewHere for first-party content (ADR-048). Name only — the public surface
    never exposes the partner's internal record."""
    if partner_id is None:
        return "NewHere"
    partner = db.get(Partner, partner_id)
    return partner.name if partner else "NewHere"


def anonymous_register(
    db: Session,
    occurrence_id: uuid.UUID,
    name: str,
    email: str,
    match_opt_in: bool,
    guest: GuestCheckout | None = None,
) -> EventParticipant:
    occ, event = _load_published(db, occurrence_id)
    if occ.status != "scheduled":
        raise problem("occurrence_cancelled", "Occurrence is cancelled.")
    assert_registerable(event)
    if not event.is_free:
        raise problem("event_not_free")

    existing = db.execute(
        select(EventParticipant).where(
            EventParticipant.occurrence_id == occurrence_id,
            EventParticipant.email == email,
        )
    ).scalar_one_or_none()
    if existing is not None:
        return existing  # idempotent on (occurrence, email)

    if is_sold_out(db, occ):
        raise problem("event_sold_out")

    # An email already tied to an account: the registration goes to that account (ADR-093).
    owner = account_for_email(db, email)
    if (
        owner is not None
        and db.execute(
            select(EventParticipant.id).where(
                EventParticipant.occurrence_id == occurrence_id,
                EventParticipant.user_id == owner.id,
            )
        ).first()
    ):
        owner = None  # already holds a seat; keep the guest row unattached
    participant = EventParticipant(
        occurrence_id=occurrence_id,
        user_id=owner.id if owner else None,  # anonymous unless the email has an account
        display_name=name,
        email=email,
        access="free",
        is_matchable=match_opt_in,
        status="registered",
        attendance_status="registered",
    )
    if guest is not None:
        participant.locale = guest.locale
        participant.ref_partner_id = guest.ref_partner_id
        participant.adult_confirmed_at = guest.consent_at
        participant.terms_accepted_at = guest.consent_at
    db.add(participant)
    db.flush()
    if guest is not None:  # the versions the guest accepted (ADR-103)
        from app.services.legal import record_acceptance

        record_acceptance(db, context="guest", email=participant.email)
    _confirm_free(db, participant, occ, event)
    logger.info(
        "anonymous_registered",
        extra={
            "extra_fields": {
                "occurrence_id": str(occurrence_id),
                "participant_id": str(participant.id),
                "match_opt_in": match_opt_in,
            }
        },
    )
    return participant


def _confirm_free(
    db: Session, participant: EventParticipant, occ: EventOccurrence, event: Event
) -> None:
    """M4 for a free guest registration (ADR-093): same recap + « Activer mon espace », and the
    organiser alert (ADR-101)."""
    from app.services.event_emails import confirm_registration
    from app.services.tickets import _activation_url

    confirm_registration(
        db,
        participant,
        occ,
        event,
        activation_url=_activation_url(participant.email, participant.locale)
        if participant.user_id is None
        else None,
    )


def guest_order_status(db: Session, order_id: uuid.UUID) -> GuestOrderStatus:
    order = db.get(EventOrder, order_id)
    if order is None:
        raise problem("order_not_found")
    occ = db.get(EventOccurrence, order.occurrence_id)
    event = db.get(Event, occ.event_id) if occ is not None else None
    if occ is None or event is None:
        raise problem("order_not_found")
    return GuestOrderStatus(
        status=order.status,
        event_title=event.title,
        start_at=occ.start_at,
        holder_name=order.holder_name,
        email=order.email,
        amount_cents=order.amount_cents,
        currency=order.currency,
        has_account=order.user_id is not None,
    )
