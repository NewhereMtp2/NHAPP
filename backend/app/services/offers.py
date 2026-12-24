"""Offer lifecycle: create/update (partner-owned), listing and detail (M7, ADR-046).

City-scoped and partner-ownership aware (ADR-013/014). An offer always belongs to a partner
(partner_id is mandatory), so even a platform admin must target a partner; the city is taken
from that partner. Members only ever see published offers within their active window.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.authz import assert_can_set_privileged, assert_same_city
from app.core.errors import problem
from app.core.logging import get_logger
from app.core.tenancy import resolve_current_city
from app.models.offer import OFFER_STATUSES, OFFER_TYPES, Offer, OfferRedemption
from app.models.organization import OrganizationMember, Partner
from app.schemas.event import ImageResponse
from app.schemas.offer import OfferCreate, OfferDetail, OfferSummary, OfferUpdate
from app.services.content_moderation import (
    is_content_admin,
    resolve_create_status,
    resolve_update_status,
)
from app.services.images import list_images
from app.services.partner_visibility import partner_hidden, partner_shown
from app.services.publisher import resolve_publisher

logger = get_logger("app.offers")


def _resolve_partner(db: Session, current_user: CurrentUser, partner_id: uuid.UUID) -> Partner:
    """Resolve the partner an offer targets, enforcing ownership/city access.

    Platform admins may target any partner in a city they can access; partner users may only
    target a partner whose organization they belong to. Mirrors `events._check_partner`.
    """
    partner = db.get(Partner, partner_id)
    if partner is None:
        raise problem("partner_not_found")
    if current_user.has_role("admin", "super_admin"):
        assert_same_city(current_user, partner.city_id)
        return partner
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


def _validate_type(offer_type: str) -> None:
    if offer_type not in OFFER_TYPES:
        raise problem("invalid_offer_type")


# An affiliate link is a NewHere commercial arrangement: the partner supplies the URL off-band,
# NewHere enters it. Partners never get the type in their form and are refused it server-side
# (client feedback 2026-07-25) — the UI hides it, this is what actually enforces it.
STAFF_ONLY_OFFER_TYPES = ("affiliate_link",)


def _assert_may_set_type(current_user: CurrentUser, offer_type: str | None) -> None:
    if offer_type in STAFF_ONLY_OFFER_TYPES and not is_content_admin(current_user):
        raise problem("forbidden", "Only NewHere can create an affiliate-link offer.")


def _assert_may_set_affiliate_url(
    current_user: CurrentUser, affiliate_url: str | None, offer_type: str | None
) -> None:
    if affiliate_url is None:
        return
    if not is_content_admin(current_user):
        raise problem("forbidden", "Only NewHere can set an affiliate link.")
    if offer_type != "affiliate_link":
        raise problem(
            "invalid_offer_type", "An affiliate link only applies to an affiliate_link offer."
        )


def _validate_status(status: str) -> None:
    if status not in OFFER_STATUSES:
        raise problem("invalid_status", "Unknown offer status.")


def create_offer(db: Session, current_user: CurrentUser, body: OfferCreate) -> Offer:
    if body.partner_id is not None:
        partner = _resolve_partner(db, current_user, body.partner_id)
        city_id = partner.city_id  # tenant denormalized from the partner (ADR-013)
    else:
        # NewHere first-party offer (NULL owner, ADR-048): platform admin only; the city defaults
        # to the active city when omitted, like first-party events (ADR-057).
        if not current_user.has_role("admin", "super_admin"):
            raise problem("partner_required")
        city_id = body.city_id or resolve_current_city(db).id
        assert_same_city(current_user, city_id)

    _validate_type(body.offer_type)
    _assert_may_set_type(current_user, body.offer_type)
    _assert_may_set_affiliate_url(current_user, body.affiliate_url, body.offer_type)
    _validate_status(body.status)
    if body.status in ("archived", "rejected"):
        raise problem("invalid_status", "Cannot create an offer in this status.")
    if body.is_featured:
        assert_can_set_privileged(current_user)

    # Partner offers go through review before publishing (ADR-072).
    status = resolve_create_status(current_user, body.status)

    offer = Offer(
        partner_id=body.partner_id,
        city_id=city_id,
        title=body.title,
        description=body.description,
        source_locale=body.source_locale,
        offer_type=body.offer_type,
        price_cents=body.price_cents,
        discount_pct=body.discount_pct,
        gift_text=body.gift_text or None,
        affiliate_url=body.affiliate_url or None,
        status=status,
        is_featured=body.is_featured,
        starts_at=body.starts_at,
        ends_at=body.ends_at,  # null = no end date
        published_at=datetime.now(UTC) if status == "published" else None,
    )
    db.add(offer)
    db.flush()
    logger.info(
        "offer_created",
        extra={
            "extra_fields": {
                "offer_id": str(offer.id),
                "partner_id": str(offer.partner_id),
                "city_id": str(offer.city_id),
                "status": offer.status,
            }
        },
    )
    return offer


def authorize_offer_edit(db: Session, current_user: CurrentUser, offer: Offer) -> None:
    """Can the user edit this offer (status, images…)? Partner offers → org membership; NewHere
    offers (NULL owner, ADR-048) → a platform admin in its city."""
    if offer.partner_id is not None:
        _resolve_partner(db, current_user, offer.partner_id)
    else:
        if not current_user.has_role("admin", "super_admin"):
            raise problem("forbidden")
        assert_same_city(current_user, offer.city_id)


def duplicate_offer(
    db: Session,
    current_user: CurrentUser,
    offer_id: uuid.UUID,
    *,
    title: str | None = None,
) -> Offer:
    """Copy a service/product into a fresh **draft** (ADR-086).

    Same reasoning as `duplicate_event`: the editorial work is copied, nothing that would make it
    live. A copy is never published, never featured, and never inherits a review verdict — it goes
    through moderation on its own merits (ADR-072).
    """
    from app.models.event import Image

    source = db.get(Offer, offer_id)
    if source is None:
        raise problem("offer_not_found")
    authorize_offer_edit(db, current_user, source)

    offer = Offer(
        partner_id=source.partner_id,
        city_id=source.city_id,
        title=(title or f"{source.title} (copie)").strip() or source.title,
        description=source.description,
        source_locale=source.source_locale,
        offer_type=source.offer_type,
        price_cents=source.price_cents,
        discount_pct=source.discount_pct,
        gift_text=source.gift_text,
        affiliate_url=source.affiliate_url,
        status="draft",
        starts_at=source.starts_at,
        ends_at=source.ends_at,
    )
    db.add(offer)
    db.flush()
    for img in db.execute(
        select(Image)
        .where(Image.entity_type == "offer", Image.entity_id == source.id)
        .order_by(Image.sort_order, Image.created_at)
    ).scalars():
        db.add(
            Image(
                entity_type="offer",
                entity_id=offer.id,
                url=img.url,
                is_cover=img.is_cover,
                sort_order=img.sort_order,
                is_external=img.is_external,
            )
        )
    db.flush()
    logger.info(
        "offer_duplicated",
        extra={"extra_fields": {"source_id": str(source.id), "offer_id": str(offer.id)}},
    )
    return offer


def update_offer(
    db: Session, current_user: CurrentUser, offer_id: uuid.UUID, body: OfferUpdate
) -> Offer:
    offer = db.get(Offer, offer_id)
    if offer is None:
        raise problem("offer_not_found")
    authorize_offer_edit(db, current_user, offer)

    if body.offer_type is not None:
        _validate_type(body.offer_type)
        _assert_may_set_type(current_user, body.offer_type)
        offer.offer_type = body.offer_type
    # The URL is checked against the type the offer ends up with, not the one it had.
    _assert_may_set_affiliate_url(current_user, body.affiliate_url, offer.offer_type)
    for field in (
        "title",
        "description",
        "starts_at",
        "ends_at",
        "price_cents",
        "discount_pct",
        "gift_text",
        "affiliate_url",
    ):
        value = getattr(body, field)
        if value is not None:
            setattr(offer, field, value)
    if body.clear_ends_at:
        offer.ends_at = None  # "no end date"
    if body.clear_price_cents:
        offer.price_cents = None  # back to "no facial price"
    if body.status is not None:
        _validate_status(body.status)
    # Archiving stays an explicit, non-review transition (a partner may withdraw its own offer);
    # every other status change routes through the review gate (ADR-072).
    if body.status == "archived":
        offer.status = "archived"
    else:
        new_status = resolve_update_status(current_user, offer.status, body.status)
        if new_status != offer.status:
            if new_status == "published" and offer.published_at is None:
                offer.published_at = datetime.now(UTC)
            if new_status in ("pending_review", "published"):
                offer.moderation_note = None
            offer.status = new_status
    if body.is_featured is not None:
        assert_can_set_privileged(current_user)
        offer.is_featured = body.is_featured
    db.flush()
    logger.info(
        "offer_updated",
        extra={"extra_fields": {"offer_id": str(offer.id), "status": offer.status}},
    )
    return offer


def delete_offer(db: Session, current_user: CurrentUser, offer_id: uuid.UUID) -> None:
    """Hard-delete an offer — only if it was never used (ADR-073). Otherwise archive it (status
    archived) to keep the redemption history. Authorized like edit."""
    from app.models.embedding import IndexedEntity
    from app.models.event import Image
    from app.models.translation import ContentTranslation

    offer = db.get(Offer, offer_id)
    if offer is None:
        raise problem("offer_not_found")
    authorize_offer_edit(db, current_user, offer)
    if _redemption_count(db, offer_id) > 0:
        raise problem("offer_has_redemptions")

    from sqlalchemy import delete as sa_delete

    db.execute(
        sa_delete(ContentTranslation).where(
            ContentTranslation.entity_type == "offer", ContentTranslation.entity_id == offer_id
        )
    )
    db.execute(sa_delete(Image).where(Image.entity_type == "offer", Image.entity_id == offer_id))
    db.execute(
        sa_delete(IndexedEntity).where(
            IndexedEntity.entity_type == "offer", IndexedEntity.entity_id == offer_id
        )
    )
    db.delete(offer)
    db.flush()
    logger.info("offer_deleted", extra={"extra_fields": {"offer_id": str(offer_id)}})


def _load_reviewable_offer(db: Session, current_user: CurrentUser, offer_id: uuid.UUID) -> Offer:
    if not is_content_admin(current_user):
        raise problem("forbidden")
    offer = db.get(Offer, offer_id)
    if offer is None:
        raise problem("offer_not_found")
    authorize_offer_edit(db, current_user, offer)
    if offer.status != "pending_review":
        raise problem("invalid_status", "Offer is not awaiting review.")
    return offer


def approve_offer(db: Session, current_user: CurrentUser, offer_id: uuid.UUID) -> Offer:
    """Admin approves a partner offer (pending_review → published) + notifies (ADR-072)."""
    offer = _load_reviewable_offer(db, current_user, offer_id)
    offer.status = "published"
    offer.moderation_note = None
    if offer.published_at is None:
        offer.published_at = datetime.now(UTC)
    db.flush()
    _notify_partner_offer_decision(db, offer.partner_id, offer.title, approved=True)
    logger.info("offer_approved", extra={"extra_fields": {"offer_id": str(offer.id)}})
    return offer


def reject_offer(db: Session, current_user: CurrentUser, offer_id: uuid.UUID, reason: str) -> Offer:
    """Admin rejects a partner offer with a reason: pending_review → rejected (ADR-072)."""
    offer = _load_reviewable_offer(db, current_user, offer_id)
    offer.status = "rejected"
    offer.moderation_note = reason
    db.flush()
    _notify_partner_offer_decision(db, offer.partner_id, offer.title, approved=False, reason=reason)
    logger.info("offer_rejected", extra={"extra_fields": {"offer_id": str(offer.id)}})
    return offer


def _notify_partner_offer_decision(
    db: Session,
    partner_id: uuid.UUID | None,
    title: str,
    *,
    approved: bool,
    reason: str | None = None,
) -> None:
    if partner_id is None:
        return
    from app.services.notifications import notify_partner_content_decision

    notify_partner_content_decision(
        db, partner_id=partner_id, kind="offer", title=title, approved=approved, reason=reason
    )


def offer_requires_premium(offer: Offer) -> bool:
    """Beta tiers (ADR-090): an offer whose only benefit is a % discount is a Premium perk; a
    welcome gift (or an offer with no discount at all) stays open to free-tier members."""
    return bool(offer.discount_pct) and not offer.gift_text


def redeem_offer(
    db: Session,
    current_user: CurrentUser,
    offer_id: uuid.UUID,
    *,
    rating: int | None = None,
    comment: str | None = None,
    promo_code: str | None = None,
) -> OfferRedemption:
    """Mark a published offer as used by the current user. One row per (offer, user); a repeat
    use increments `times_used` (reusable local promo, user.md). An optional 1-5 rating/comment
    (ADR-027) can be attached on the first or a later call. An optional partner coupon scoped to
    this offer is validated and consumed here (ADR-085) — it caps how many members can claim the
    benefit, so an invalid or exhausted code fails the whole redeem rather than passing silently."""
    from app.services.promo import record_redemption, validate_promo

    offer = db.get(Offer, offer_id)
    visible = offer is not None and (
        current_user.can_access_all_cities or offer.city_id in current_user.allowed_city_ids
    )
    if offer is None or not visible or offer.status != "published":
        raise problem("offer_not_found")
    if partner_hidden(db, offer.partner_id):
        raise problem("offer_not_found")
    _assert_premium_if_needed(db, current_user, offer)

    promo = (
        validate_promo(
            db,
            code=promo_code,
            kind="offer_redemption",
            offer_id=offer_id,
        )
        if promo_code
        else None
    )

    existing = db.execute(
        select(OfferRedemption).where(
            OfferRedemption.offer_id == offer_id,
            OfferRedemption.user_id == current_user.id,
        )
    ).scalar_one_or_none()
    if existing is not None:
        existing.times_used += 1
        existing.redeemed_at = datetime.now(UTC)
        if rating is not None:
            existing.rating = rating
        if comment is not None:
            existing.comment = comment
        db.flush()
        if promo is not None:
            record_redemption(db, promo, user_id=current_user.id, offer_redemption_id=existing.id)
        return existing

    redemption = OfferRedemption(
        offer_id=offer_id,
        user_id=current_user.id,
        status="redeemed",
        times_used=1,
        redeemed_at=datetime.now(UTC),
        rating=rating,
        comment=comment,
    )
    db.add(redemption)
    db.flush()
    if promo is not None:
        record_redemption(db, promo, user_id=current_user.id, offer_redemption_id=redemption.id)
    logger.info(
        "offer_redeemed",
        extra={
            "extra_fields": {
                "offer_id": str(offer_id),
                "user_id": str(current_user.id),
                "partner_id": str(offer.partner_id),
                "redemption_id": str(redemption.id),
            }
        },
    )
    return redemption


def _assert_premium_if_needed(db: Session, current_user: CurrentUser, offer: Offer) -> None:
    from app.core.authz import is_staff_or_partner
    from app.services.subscriptions import has_active_subscription

    if not offer_requires_premium(offer) or is_staff_or_partner(current_user):
        return
    if not has_active_subscription(db, current_user.id):
        raise problem("premium_required")


# ---- read models -----------------------------------------------------------


def _redemption_count(db: Session, offer_id: uuid.UUID) -> int:
    """Total uses of an offer = sum of every member's `times_used` (user.md summary)."""
    return int(
        db.execute(
            select(func.coalesce(func.sum(OfferRedemption.times_used), 0)).where(
                OfferRedemption.offer_id == offer_id
            )
        ).scalar_one()
    )


def _my_times_used(db: Session, user_id: uuid.UUID, offer_id: uuid.UUID) -> int:
    return int(
        db.execute(
            select(func.coalesce(OfferRedemption.times_used, 0)).where(
                OfferRedemption.offer_id == offer_id,
                OfferRedemption.user_id == user_id,
            )
        ).scalar_one_or_none()
        or 0
    )


def list_offers(
    db: Session,
    current_user: CurrentUser,
    *,
    status: str | None = None,
    offer_type: str | None = None,
    partner_id: uuid.UUID | None = None,
    first_party: bool = False,
    limit: int = 20,
) -> list[Offer]:
    """City-scoped offer listing. The member catalogue shows only `published` offers within
    their active window (starts_at ≤ now ≤ ends_at, nulls = open-ended) — for everyone, staff
    included, so the surface can be tested from any account (ADR-078). Passing `status`
    explicitly switches to the editorial view, and is staff-only.
    `partner_id`/`first_party` scope to a publisher's profile page."""
    from app.core.authz import filter_by_city

    stmt = filter_by_city(select(Offer), Offer, current_user)
    is_staff = current_user.has_role("admin", "super_admin", "partner_admin", "partner_member")
    if is_staff and status:
        _validate_status(status)
        stmt = stmt.where(Offer.status == status)
    else:
        now = datetime.now(UTC)
        stmt = stmt.where(
            Offer.status == "published",
            partner_shown(Offer.partner_id),
            (Offer.starts_at.is_(None)) | (Offer.starts_at <= now),
            (Offer.ends_at.is_(None)) | (Offer.ends_at >= now),
        )
    if partner_id is not None:
        stmt = stmt.where(Offer.partner_id == partner_id)
    if first_party:
        stmt = stmt.where(Offer.partner_id.is_(None))
    if offer_type:
        _validate_type(offer_type)
        stmt = stmt.where(Offer.offer_type == offer_type)
    # Featured first (ADR-048 — lets NewHere hoist a chosen partner offer to the top), then
    # NewHere's own offers (partner_id NULL) ahead of partner offers, then most recent.
    stmt = stmt.order_by(
        Offer.is_featured.desc(),
        Offer.partner_id.is_(None).desc(),
        Offer.created_at.desc(),
    ).limit(limit)
    return list(db.execute(stmt).scalars())


def list_partner_offers(db: Session, user_id: uuid.UUID) -> list[Offer]:
    """Offers across every partner the user manages (for the /partner surface)."""
    from app.services.partner import managed_partner_ids

    ids = managed_partner_ids(db, user_id)
    if not ids:
        return []
    return list(
        db.execute(
            select(Offer).where(Offer.partner_id.in_(ids)).order_by(Offer.created_at.desc())
        ).scalars()
    )


def redeemed_offer_ids(
    db: Session, user_id: uuid.UUID, offer_ids: list[uuid.UUID]
) -> set[uuid.UUID]:
    """Which of the given offers the user has already redeemed (single query, for listings)."""
    if not offer_ids:
        return set()
    return set(
        db.execute(
            select(OfferRedemption.offer_id).where(
                OfferRedemption.user_id == user_id,
                OfferRedemption.offer_id.in_(offer_ids),
            )
        ).scalars()
    )


def redemption_counts(db: Session, offer_ids: list[uuid.UUID]) -> dict[uuid.UUID, int]:
    """Total uses per offer (sum of times_used) in one grouped query."""
    if not offer_ids:
        return {}
    rows = db.execute(
        select(OfferRedemption.offer_id, func.coalesce(func.sum(OfferRedemption.times_used), 0))
        .where(OfferRedemption.offer_id.in_(offer_ids))
        .group_by(OfferRedemption.offer_id)
    ).all()
    return {offer_id: int(count) for offer_id, count in rows}


def my_times_used_map(
    db: Session, user_id: uuid.UUID, offer_ids: list[uuid.UUID]
) -> dict[uuid.UUID, int]:
    """The current user's use count per offer (one query, for listings)."""
    if not offer_ids:
        return {}
    rows = db.execute(
        select(OfferRedemption.offer_id, OfferRedemption.times_used).where(
            OfferRedemption.user_id == user_id,
            OfferRedemption.offer_id.in_(offer_ids),
        )
    ).all()
    return {offer_id: int(count) for offer_id, count in rows}


def build_summary(
    db: Session,
    offer: Offer,
    *,
    redeemed: bool = False,
    redemption_count: int | None = None,
    my_times_used: int = 0,
) -> OfferSummary:
    return OfferSummary(
        id=offer.id,
        partner_id=offer.partner_id,
        city_id=offer.city_id,
        title=offer.title,
        description=offer.description,
        offer_type=offer.offer_type,
        status=offer.status,
        moderation_note=offer.moderation_note,
        price_cents=offer.price_cents,
        price_max_cents=offer.price_max_cents,
        kind=offer.kind,
        payment_mode=offer.payment_mode,
        details=dict(offer.details or {}),
        discount_pct=offer.discount_pct,
        requires_premium=offer_requires_premium(offer),
        gift_text=offer.gift_text,
        affiliate_url=offer.affiliate_url,
        starts_at=offer.starts_at,
        ends_at=offer.ends_at,
        publisher=resolve_publisher(db, offer.partner_id),
        is_featured=offer.is_featured,
        redeemed_by_me=redeemed,
        my_times_used=my_times_used,
        redemption_count=redemption_count,
    )


def _document_links(db: Session, offer: Offer) -> list:
    from app.schemas.event import DocumentLink
    from app.services.legal import documents_for

    return [
        DocumentLink(kind=d.kind, title=d.title, url=d.url)
        for d in documents_for(db, offer.partner_id, offer_id=offer.id)
    ]


def build_detail(db: Session, offer: Offer, *, user_id: uuid.UUID | None = None) -> OfferDetail:
    # NULL partner = NewHere (ADR-048); the proper publisher block (name+logo) lands next slice.
    partner = db.get(Partner, offer.partner_id) if offer.partner_id else None
    my_uses = _my_times_used(db, user_id, offer.id) if user_id is not None else 0
    return OfferDetail(
        id=offer.id,
        partner_id=offer.partner_id,
        partner_name=partner.name if partner else "NewHere",
        publisher=resolve_publisher(db, offer.partner_id),
        city_id=offer.city_id,
        title=offer.title,
        description=offer.description,
        source_locale=offer.source_locale,
        offer_type=offer.offer_type,
        status=offer.status,
        moderation_note=offer.moderation_note,
        price_cents=offer.price_cents,
        price_max_cents=offer.price_max_cents,
        kind=offer.kind,
        payment_mode=offer.payment_mode,
        details=dict(offer.details or {}),
        documents=_document_links(db, offer),
        discount_pct=offer.discount_pct,
        requires_premium=offer_requires_premium(offer),
        gift_text=offer.gift_text,
        affiliate_url=offer.affiliate_url,
        starts_at=offer.starts_at,
        ends_at=offer.ends_at,
        is_featured=offer.is_featured,
        images=[
            ImageResponse(
                id=i.id,
                url=i.url,
                is_cover=i.is_cover,
                sort_order=i.sort_order,
                is_external=i.is_external,
            )
            for i in list_images(db, "offer", offer.id)
        ],
        redemption_count=_redemption_count(db, offer.id),
        redeemed_by_me=my_uses > 0,
        my_times_used=my_uses,
    )
