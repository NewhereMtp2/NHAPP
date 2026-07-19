"""Admin activity feed (ADR-068): coarse business events, derived on read from existing tables.

No new write-everywhere table and no overlap with Mixpanel (which gets the granular product events,
ADR-038): each builder pulls the most recent rows from a domain table, maps them to a human FR
`ActivityItem`, and `recent_activity` merges + sorts + truncates. City-scoped via the same helpers
as the rest of the back-office (ADR-055); platform-ops events (scrape, admin actions) are global.
"""

from __future__ import annotations

from sqlalchemy import Select, select
from sqlalchemy.orm import Session, aliased

from app.api.deps import CurrentUser
from app.models.event import Event, EventOccurrence
from app.models.invitation import PartnerInvitation
from app.models.job_log import JobLog
from app.models.match import RELATIONSHIP_LABELS_FR, Match, MatchIntent
from app.models.moderation import UserReport
from app.models.offer import Offer, OfferRedemption
from app.models.organization import Partner
from app.models.participant import EventParticipant
from app.models.payment import EventOrder
from app.models.source import ScrapedEvent
from app.models.subscription import Subscription
from app.models.user import User
from app.schemas.activity import ActivityItem
from app.services.admin_metrics import _audit_summary, _restrict, scoped_city_ids
from app.services.matching import displayed_match_type

CityIds = set | None


def recent_activity(
    db: Session, user: CurrentUser, *, limit: int = 50, types: set[str] | None = None
) -> list[ActivityItem]:
    cids = scoped_city_ids(user)
    builders = [
        _subscriptions,
        _registrations,
        _paid_orders,
        _events_approved,
        _offers_created,
        _partners_onboarded,
        _match_intents,
        _matches,
        _offer_redemptions,
        _accounts_deleted,
        _reports,
        _scrape_runs,
    ]
    if cids is None:  # admin actions carry no city tag → only the all-cities admin sees them
        builders.append(_admin_actions)

    items: list[ActivityItem] = []
    for build in builders:
        items.extend(build(db, cids, limit))
    if types is not None:
        items = [i for i in items if i.type in types]
    items.sort(key=lambda i: i.at, reverse=True)
    return items[:limit]


def _by_occurrence(stmt: Select, cids: CityIds) -> Select:
    """Restrict an event-occurrence-joined query to the admin's cities (via Event.city_id)."""
    return _restrict(stmt, Event.city_id, cids)


def _subscriptions(db: Session, cids: CityIds, limit: int) -> list[ActivityItem]:
    stmt = (
        select(Subscription, User.email)
        .join(User, User.id == Subscription.user_id)
        .where(Subscription.status == "active")
        .order_by(Subscription.created_at.desc())
        .limit(limit)
    )
    stmt = _restrict(stmt, User.city_id, cids)
    return [
        ActivityItem(
            type="subscription_started",
            at=sub.created_at,
            summary=f"Nouvel abonnement {sub.plan} — {email}",
            actor=email,
            meta={"plan": sub.plan},
        )
        for sub, email in db.execute(stmt).all()
    ]


def _registrations(db: Session, cids: CityIds, limit: int) -> list[ActivityItem]:
    stmt = (
        select(EventParticipant, Event.title, Event.slug)
        .join(EventOccurrence, EventOccurrence.id == EventParticipant.occurrence_id)
        .join(Event, Event.id == EventOccurrence.event_id)
        .where(EventParticipant.access == "free", EventParticipant.status == "registered")
        .order_by(EventParticipant.created_at.desc())
        .limit(limit)
    )
    out: list[ActivityItem] = []
    for p, title, slug in db.execute(_by_occurrence(stmt, cids)).all():
        anon = p.user_id is None
        who = p.display_name + (f" ({p.email})" if anon and p.email else "")
        out.append(
            ActivityItem(
                type="free_registration",
                at=p.created_at,
                summary=f"Inscription gratuite — {who} → {title}",
                actor=p.email,
                meta={"event_slug": slug, "has_account": not anon},
            )
        )
    return out


def _paid_orders(db: Session, cids: CityIds, limit: int) -> list[ActivityItem]:
    stmt = (
        select(EventOrder, Event.title, Event.slug)
        .join(EventOccurrence, EventOccurrence.id == EventOrder.occurrence_id)
        .join(Event, Event.id == EventOccurrence.event_id)
        .where(EventOrder.status == "paid")
        .order_by(EventOrder.updated_at.desc())
        .limit(limit)
    )
    out: list[ActivityItem] = []
    for o, title, slug in db.execute(_by_occurrence(stmt, cids)).all():
        anon = o.user_id is None
        amount = f"{o.amount_cents / 100:.2f} {(o.currency or 'eur').upper()}"
        who = o.holder_name or o.email or "?"
        if anon and o.email:
            who = f"{who} ({o.email})"  # no account → surface the email
        out.append(
            ActivityItem(
                type="paid_order",
                at=o.updated_at,
                summary=f"Inscription payante {amount} — {who} → {title}",
                actor=o.email,
                meta={
                    "event_slug": slug,
                    "amount_cents": o.amount_cents,
                    "has_account": not anon,
                },
            )
        )
    return out


def _events_approved(db: Session, cids: CityIds, limit: int) -> list[ActivityItem]:
    stmt = (
        select(ScrapedEvent, Event.title, Event.slug)
        .join(Event, Event.id == ScrapedEvent.candidate_event_id)
        .where(ScrapedEvent.review_status == "approved", ScrapedEvent.reviewed_at.isnot(None))
        .order_by(ScrapedEvent.reviewed_at.desc())
        .limit(limit)
    )
    out: list[ActivityItem] = []
    for se, title, slug in db.execute(_restrict(stmt, Event.city_id, cids)).all():
        out.append(
            ActivityItem(
                type="event_approved",
                at=se.reviewed_at,
                summary=f"Événement modéré : {title}" + (" (scrapé)" if se.source_id else ""),
                meta={"event_slug": slug, "scraped": se.source_id is not None},
            )
        )
    return out


def _offers_created(db: Session, cids: CityIds, limit: int) -> list[ActivityItem]:
    stmt = (
        select(Offer, Partner.name)
        .outerjoin(Partner, Partner.id == Offer.partner_id)
        .order_by(Offer.created_at.desc())
        .limit(limit)
    )
    out: list[ActivityItem] = []
    for offer, partner_name in db.execute(_restrict(stmt, Offer.city_id, cids)).all():
        publisher = partner_name or "NewHere"
        out.append(
            ActivityItem(
                type="offer_created",
                at=offer.created_at,
                summary=f"Nouvelle offre : {offer.title} — {publisher}",
                meta={"publisher": publisher, "first_party": partner_name is None},
            )
        )
    return out


def _partners_onboarded(db: Session, cids: CityIds, limit: int) -> list[ActivityItem]:
    stmt = (
        select(PartnerInvitation, Partner.name, User.email)
        .join(Partner, Partner.id == PartnerInvitation.partner_id)
        .outerjoin(User, User.id == PartnerInvitation.accepted_by)
        .where(
            PartnerInvitation.status == "accepted",
            PartnerInvitation.accepted_at.isnot(None),
        )
        .order_by(PartnerInvitation.accepted_at.desc())
        .limit(limit)
    )
    return [
        ActivityItem(
            type="partner_onboarded",
            at=inv.accepted_at,
            summary=f"Partenaire onboardé : {name}",
            actor=email,
            meta={},
        )
        for inv, name, email in db.execute(_restrict(stmt, Partner.city_id, cids)).all()
    ]


def _match_intents(db: Session, cids: CityIds, limit: int) -> list[ActivityItem]:
    src = aliased(EventParticipant)
    dst = aliased(EventParticipant)
    stmt = (
        select(MatchIntent, src.display_name, dst.display_name)
        .join(EventOccurrence, EventOccurrence.id == MatchIntent.occurrence_id)
        .join(Event, Event.id == EventOccurrence.event_id)
        .join(src, src.id == MatchIntent.from_participant_id)
        .join(dst, dst.id == MatchIntent.to_participant_id)
        .order_by(MatchIntent.created_at.desc())
        .limit(limit)
    )
    # Admin-facing log: the declared type is shown (admins see the real choices).
    return [
        ActivityItem(
            type="match_intent_declared",
            at=mi.created_at,
            summary=(
                f"Intention de match : {a} → {b} "
                f"({RELATIONSHIP_LABELS_FR.get(mi.relationship_type, mi.relationship_type)})"
            ),
            meta={"relationship_type": mi.relationship_type},
        )
        for mi, a, b in db.execute(_by_occurrence(stmt, cids)).all()
    ]


def _matches(db: Session, cids: CityIds, limit: int) -> list[ActivityItem]:
    pa = aliased(EventParticipant)
    pb = aliased(EventParticipant)
    stmt = (
        select(Match, pa.display_name, pb.display_name)
        .join(EventOccurrence, EventOccurrence.id == Match.occurrence_id)
        .join(Event, Event.id == EventOccurrence.event_id)
        .join(pa, pa.id == Match.participant_a_id)
        .join(pb, pb.id == Match.participant_b_id)
        .order_by(Match.matched_at.desc())
        .limit(limit)
    )

    # Admins see the real per-side choices AND the type members are shown ("ami" on a mismatch).
    def fr(t: str) -> str:
        return RELATIONSHIP_LABELS_FR.get(t, t)

    out: list[ActivityItem] = []
    for m, a, b in db.execute(_by_occurrence(stmt, cids)).all():
        dt = displayed_match_type(m.type_a, m.type_b)
        real = f"{fr(m.type_a)}/{fr(m.type_b)}"
        # Only annotate the members' view when it differs from the raw pair.
        shown = f"{real} → {fr(dt)}" if m.type_a != m.type_b else fr(dt)
        out.append(
            ActivityItem(
                type="match_formed",
                at=m.matched_at,
                summary=f"Match : {a} ↔ {b} ({shown})",
                meta={"type_a": m.type_a, "type_b": m.type_b, "display_type": dt},
            )
        )
    return out


def _offer_redemptions(db: Session, cids: CityIds, limit: int) -> list[ActivityItem]:
    stmt = (
        select(OfferRedemption, Offer.title, User.email)
        .join(Offer, Offer.id == OfferRedemption.offer_id)
        .outerjoin(User, User.id == OfferRedemption.user_id)
        .order_by(OfferRedemption.created_at.desc())
        .limit(limit)
    )
    return [
        ActivityItem(
            type="offer_redeemed",
            at=r.created_at,
            summary=f"Offre utilisée : {title} — {email or '?'}",
            actor=email,
            meta={},
        )
        for r, title, email in db.execute(_restrict(stmt, Offer.city_id, cids)).all()
    ]


def _accounts_deleted(db: Session, cids: CityIds, limit: int) -> list[ActivityItem]:
    stmt = (
        select(User)
        .where(User.status == "anonymized", User.deleted_at.isnot(None))
        .order_by(User.deleted_at.desc())
        .limit(limit)
    )
    return [
        ActivityItem(
            type="account_deleted",
            at=u.deleted_at,
            summary="Compte supprimé (RGPD)",
            meta={},
        )
        for u in db.execute(_restrict(stmt, User.city_id, cids)).scalars()
    ]


def _reports(db: Session, cids: CityIds, limit: int) -> list[ActivityItem]:
    stmt = (
        select(UserReport)
        .join(User, User.id == UserReport.reported_user_id)
        .order_by(UserReport.created_at.desc())
        .limit(limit)
    )
    return [
        ActivityItem(
            type="user_reported",
            at=r.created_at,
            summary=f"Signalement utilisateur ({r.reason})",
            meta={"status": r.status},
        )
        for r in db.execute(_restrict(stmt, User.city_id, cids)).scalars()
    ]


def _scrape_runs(db: Session, cids: CityIds, limit: int) -> list[ActivityItem]:
    # Platform-ops (ADR-055): scrape runs are global, like the dashboard ingestion counters.
    stmt = (
        select(JobLog)
        .where(JobLog.job_type == "scrape")
        .order_by(JobLog.created_at.desc())
        .limit(limit)
    )
    out: list[ActivityItem] = []
    for log in db.execute(stmt).scalars():
        meta = log.meta or {}
        name = meta.get("source_name", log.message or "?")
        if log.status == "finished":
            n = meta.get("candidates")
            summary = f"Scraping terminé — {name}" + (f" ({n} candidats)" if n is not None else "")
            kind = "scrape_finished"
        else:
            summary = f"Scraping lancé — {name}"
            kind = "scrape_started"
        out.append(ActivityItem(type=kind, at=log.created_at, summary=summary, meta=meta))
    return out


def _admin_actions(db: Session, cids: CityIds, limit: int) -> list[ActivityItem]:
    from app.models.audit import AdminAuditLog

    stmt = select(AdminAuditLog).order_by(AdminAuditLog.created_at.desc()).limit(limit)
    out: list[ActivityItem] = []
    for log in db.execute(stmt).scalars():
        email = db.scalar(select(User.email).where(User.id == log.admin_user_id))
        out.append(
            ActivityItem(
                type="admin_action",
                at=log.created_at,
                summary=_audit_summary(log.action, log.meta or {}),
                actor=email,
                meta={"action": log.action, "entity_type": log.entity_type},
            )
        )
    return out
