"""Admin « Partenaires » section (SPEC admin-partenaires lot 1, ADR-111).

Statuses: the stored lifecycle is `active | suspended | archived`. For an active partner the list
shows where onboarding stands, derived from its invitations and members:
`to_invite` (nothing sent) → `invited` (a pending invitation) → `active` (a member joined).

Suspending, archiving and deleting replace the old « Remove » (ADR-101), which cancelled and
refunded every future date. None of these actions cancels a ticket: suspended or archived, the
partner's events and offers are only hidden and stop selling (services/partner_visibility.py).
Hard delete is refused, server side, for any partner with history.

Every action is written to `admin_audit_logs` with the partner, its author and the values before
and after. Suspending or archiving also emails the other admins (no blocking double validation).
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import Select, and_, case, delete, exists, func, or_, select, update
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.authz import assert_same_city
from app.core.config import get_settings
from app.core.errors import problem
from app.core.logging import get_logger
from app.models.audit import AdminAuditLog
from app.models.event import Event, EventOccurrence
from app.models.invitation import PartnerInvitation
from app.models.offer import Offer
from app.models.organization import Organization, OrganizationMember, Partner
from app.models.participant import EventParticipant, EventWaitlistEntry
from app.models.payment import EventOrder, PartnerInvoice, PartnerPayout
from app.models.promo import PromoCode
from app.models.user import User, UserRole
from app.services.audit import record_audit
from app.services.partner_code import normalize_code

logger = get_logger("app.partner_admin")

TYPES = ("partenaire", "city_connector")
DISPLAY_STATUSES = ("to_invite", "invited", "active", "suspended", "archived")
PAGE_SIZE = 50
STALE_INVITE_AFTER = timedelta(days=7)
SORTS = ("name", "code", "status", "offers_online", "participants", "created_at")


# ---- statuses and list ------------------------------------------------------------------------


def _has_member():
    return exists().where(OrganizationMember.organization_id == Partner.organization_id)


def _has_pending_invite():
    return exists().where(
        PartnerInvitation.partner_id == Partner.id, PartnerInvitation.status == "pending"
    )


def display_status_expr():
    return case(
        (Partner.status != "active", Partner.status),
        (_has_member(), "active"),
        (_has_pending_invite(), "invited"),
        else_="to_invite",
    )


def _offers_online_expr():
    now = datetime.now(UTC)
    offers = (
        select(func.count(Offer.id))
        .where(
            Offer.partner_id == Partner.id,
            Offer.status == "published",
            or_(Offer.ends_at.is_(None), Offer.ends_at >= now),
        )
        .scalar_subquery()
    )
    events = (
        select(func.count(Event.id))
        .where(Event.partner_id == Partner.id, Event.status == "published")
        .scalar_subquery()
    )
    return offers + events


def _participants_expr():
    """Valid tickets: registered participants of the partner's events. A refunded or cancelled
    ticket has status `cancelled` and is not counted."""
    return (
        select(func.count(EventParticipant.id))
        .join(EventOccurrence, EventOccurrence.id == EventParticipant.occurrence_id)
        .join(Event, Event.id == EventOccurrence.event_id)
        .where(Event.partner_id == Partner.id, EventParticipant.status == "registered")
        .scalar_subquery()
    )


def _stale_invites_filter(now: datetime):
    return and_(
        PartnerInvitation.status == "pending",
        func.coalesce(PartnerInvitation.reminded_at, PartnerInvitation.created_at)
        < now - STALE_INVITE_AFTER,
    )


def join_url(code: str) -> str:
    return f"{get_settings().app_url}/join?ref={code}"


def _scoped(stmt: Select, current_user: CurrentUser) -> Select:
    if not current_user.can_access_all_cities:
        stmt = stmt.where(Partner.city_id.in_(current_user.allowed_city_ids))
    return stmt


def list_partners(
    db: Session,
    current_user: CurrentUser,
    *,
    q: str | None = None,
    status: str | None = None,
    type: str | None = None,
    period_days: int | None = None,
    sort: str = "name",
    desc: bool = False,
    page: int = 1,
) -> dict[str, Any]:
    """« Tous les partenaires »: searched, filtered, sorted and paginated server side. Archived
    partners are left out unless asked for by status."""
    status_col = display_status_expr().label("display_status")
    offers_col = _offers_online_expr().label("offers_online")
    participants_col = _participants_expr().label("participants")
    stmt = _scoped(select(Partner, status_col, offers_col, participants_col), current_user)

    if status:
        if status not in DISPLAY_STATUSES:
            raise problem("validation_error", "Unknown status.")
        stmt = stmt.where(display_status_expr() == status)
    else:
        stmt = stmt.where(Partner.status != "archived")
    if type:
        if type not in TYPES:
            raise problem("invalid_partner_type")
        stmt = stmt.where(Partner.type == type)
    if period_days:
        stmt = stmt.where(Partner.created_at >= datetime.now(UTC) - timedelta(days=period_days))
    if q and q.strip():
        like = f"%{q.strip()}%"
        member_email = (
            select(1)
            .select_from(OrganizationMember)
            .join(User, User.id == OrganizationMember.user_id)
            .where(
                OrganizationMember.organization_id == Partner.organization_id,
                User.email.ilike(like),
            )
            .exists()
        )
        invite_email = (
            select(1)
            .select_from(PartnerInvitation)
            .where(PartnerInvitation.partner_id == Partner.id, PartnerInvitation.email.ilike(like))
            .exists()
        )
        stmt = stmt.where(
            or_(
                Partner.name.ilike(like),
                Partner.ref_code == normalize_code(q),
                member_email,
                invite_email,
            )
        )

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    sort_col = {
        "name": func.lower(Partner.name),
        "code": Partner.ref_code,
        "status": status_col,
        "offers_online": offers_col,
        "participants": participants_col,
        "created_at": Partner.created_at,
    }.get(sort)
    if sort_col is None:
        raise problem("validation_error", "Unknown sort.")
    stmt = stmt.order_by(sort_col.desc() if desc else sort_col.asc(), Partner.id)
    page = max(page, 1)
    rows = db.execute(stmt.offset((page - 1) * PAGE_SIZE).limit(PAGE_SIZE)).all()

    now = datetime.now(UTC)
    stale = db.scalar(
        _scoped(
            select(func.count(PartnerInvitation.id))
            .join(Partner, Partner.id == PartnerInvitation.partner_id)
            .where(_stale_invites_filter(now), Partner.status == "active"),
            current_user,
        )
    )
    return {
        "items": [_row(db, p, s, o, n) for p, s, o, n in rows],
        "total": int(total),
        "page": page,
        "page_size": PAGE_SIZE,
        "stale_invites": int(stale or 0),
    }


def _members(db: Session, partner: Partner) -> list[dict]:
    rows = db.execute(
        select(
            User.email, User.display_name, OrganizationMember.role, OrganizationMember.created_at
        )
        .join(OrganizationMember, OrganizationMember.user_id == User.id)
        .where(OrganizationMember.organization_id == partner.organization_id)
        .order_by(OrganizationMember.created_at)
    ).all()
    return [{"email": e, "display_name": dn, "role": r, "joined_at": j} for e, dn, r, j in rows]


def _row(db: Session, p: Partner, status: str, offers: int, participants: int) -> dict:
    members = _members(db, p)
    pending = db.scalar(
        select(func.count())
        .select_from(PartnerInvitation)
        .where(PartnerInvitation.partner_id == p.id, PartnerInvitation.status == "pending")
    )
    return {
        "id": p.id,
        "name": p.name,
        "city_id": p.city_id,
        "type": p.type,
        "verified_at": p.verified_at,
        "code": p.ref_code,
        "join_url": join_url(p.ref_code),
        "status": status,
        "offers_online": int(offers or 0),
        "participants": int(participants or 0),
        "members": members,
        "pending_invites": int(pending or 0),
        "account_created": bool(members),
        "created_at": p.created_at,
        "suspended_at": p.suspended_at,
        "archived_at": p.archived_at,
    }


def partner_detail(db: Session, current_user: CurrentUser, partner_id: uuid.UUID) -> dict:
    partner = _load(db, current_user, partner_id)
    status_col = display_status_expr()
    s, o, n = db.execute(
        select(status_col, _offers_online_expr(), _participants_expr()).where(
            Partner.id == partner_id
        )
    ).one()
    return _row(db, partner, s, o, n)


def display_status(db: Session, partner: Partner) -> str:
    return db.scalar(select(display_status_expr()).where(Partner.id == partner.id)) or "to_invite"


# ---- actions ----------------------------------------------------------------------------------


def _load(db: Session, current_user: CurrentUser, partner_id: uuid.UUID) -> Partner:
    partner = db.get(Partner, partner_id)
    if partner is None:
        raise problem("partner_not_found")
    assert_same_city(current_user, partner.city_id)
    return partner


def _snapshot(partner: Partner) -> dict[str, Any]:
    return {
        "status": partner.status,
        "type": partner.type,
        "verified": partner.verified_at is not None,
    }


def _audit(
    db: Session,
    actor: CurrentUser,
    partner: Partner | None,
    action: str,
    *,
    before: dict | None = None,
    after: dict | None = None,
    meta: dict | None = None,
    entity_type: str = "partner",
    entity_id: uuid.UUID | None = None,
) -> None:
    record_audit(
        db,
        admin_user_id=actor.id,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id or (partner.id if partner else None),
        partner_id=partner.id if partner else None,
        before=before,
        after=after,
        meta=meta,
    )


def suspend_partner(
    db: Session, actor: CurrentUser, partner_id: uuid.UUID, reason: str | None = None
) -> Partner:
    """Offers and events hidden, code inactive, nothing cancelled: sold tickets stay valid and
    participants keep their access. The team keeps a read-only portal."""
    partner = _load(db, actor, partner_id)
    if partner.status != "active":
        raise problem("invalid_partner_status")
    before = _snapshot(partner)
    partner.status = "suspended"
    partner.suspended_at = datetime.now(UTC)
    db.flush()
    _audit(
        db,
        actor,
        partner,
        "partner_suspended",
        before=before,
        after=_snapshot(partner),
        meta={"reason": reason} if reason else None,
    )
    _notify_other_admins(db, actor, partner, "suspended", reason)
    return partner


def reactivate_partner(db: Session, actor: CurrentUser, partner_id: uuid.UUID) -> Partner:
    partner = _load(db, actor, partner_id)
    if partner.status != "suspended":
        raise problem("invalid_partner_status")
    before = _snapshot(partner)
    partner.status = "active"
    partner.suspended_at = None
    db.flush()
    _audit(db, actor, partner, "partner_reactivated", before=before, after=_snapshot(partner))
    return partner


def archive_partner(
    db: Session, actor: CurrentUser, partner_id: uuid.UUID, reason: str | None = None
) -> Partner:
    """The partner leaves: hidden from the default list, its content hidden and no longer sold,
    the team's portal access ends and pending invitations are cancelled. Future dates are NOT
    cancelled: sold tickets stay valid. Members and records are kept."""
    partner = _load(db, actor, partner_id)
    if partner.status == "archived":
        raise problem("invalid_partner_status")
    before = _snapshot(partner)
    now = datetime.now(UTC)
    partner.status = "archived"
    partner.archived_at = now
    for invite in db.execute(
        select(PartnerInvitation).where(
            PartnerInvitation.partner_id == partner.id, PartnerInvitation.status == "pending"
        )
    ).scalars():
        invite.status = "revoked"
        invite.cancelled_at = now
    db.flush()
    _audit(
        db,
        actor,
        partner,
        "partner_archived",
        before=before,
        after=_snapshot(partner),
        meta={"reason": reason} if reason else None,
    )
    _notify_other_admins(db, actor, partner, "archived", reason)
    return partner


def history_blockers(db: Session, partner: Partner) -> list[str]:
    """What prevents a hard delete. Empty = the partner never had a member, an offer, an event,
    a sale, a referred user, a payout, an invoice or a Stripe account."""
    event_ids = select(Event.id).where(Event.partner_id == partner.id)
    occurrence_ids = select(EventOccurrence.id).where(EventOccurrence.event_id.in_(event_ids))
    checks: list[tuple[str, Any]] = [
        ("members", exists().where(OrganizationMember.organization_id == partner.organization_id)),
        ("offers", exists().where(Offer.partner_id == partner.id)),
        ("events", exists().where(Event.partner_id == partner.id)),
        ("promos", exists().where(PromoCode.owner_partner_id == partner.id)),
        ("sales", exists().where(EventOrder.occurrence_id.in_(occurrence_ids))),
        ("referred_sales", exists().where(EventOrder.ref_partner_id == partner.id)),
        ("referred_participants", exists().where(EventParticipant.ref_partner_id == partner.id)),
        ("referred_waitlist", exists().where(EventWaitlistEntry.ref_partner_id == partner.id)),
        ("referred_users", exists().where(User.referral_partner_id == partner.id)),
        ("payouts", exists().where(PartnerPayout.partner_id == partner.id)),
        ("invoices", exists().where(PartnerInvoice.partner_id == partner.id)),
    ]
    blockers = [name for name, clause in checks if db.scalar(select(clause))]
    if partner.stripe_account_id:
        blockers.append("stripe_account")
    return blockers


def delete_partner(db: Session, actor: CurrentUser, partner_id: uuid.UUID) -> None:
    """Hard delete, only for a partner created by mistake: refused (409) as soon as anything
    points at it. The audit trail keeps the deletion with the partner's name and code."""
    partner = _load(db, actor, partner_id)
    blockers = history_blockers(db, partner)
    if blockers:
        raise problem("partner_has_history", f"Blocked by: {', '.join(blockers)}.")
    trace = {"name": partner.name, "code": partner.ref_code, **_snapshot(partner)}
    # Earlier audit rows keep their entity_id; only the FK to the vanishing row is cleared.
    db.execute(
        update(AdminAuditLog).where(AdminAuditLog.partner_id == partner.id).values(partner_id=None)
    )
    db.execute(delete(PartnerInvitation).where(PartnerInvitation.partner_id == partner.id))
    org_id = partner.organization_id
    db.delete(partner)
    db.flush()
    if not db.scalar(select(exists().where(Partner.organization_id == org_id))):
        db.execute(delete(Organization).where(Organization.id == org_id))
    _audit(db, actor, None, "partner_deleted", before=trace, entity_id=partner_id)
    logger.info("partner_deleted", extra={"extra_fields": {"partner_id": str(partner_id)}})


def set_partner_type(db: Session, actor: CurrentUser, partner_id: uuid.UUID, type: str) -> Partner:
    if type not in TYPES:
        raise problem("invalid_partner_type")
    partner = _load(db, actor, partner_id)
    if partner.type == type:
        return partner
    before = _snapshot(partner)
    partner.type = type
    db.flush()
    _audit(db, actor, partner, "partner_type_changed", before=before, after=_snapshot(partner))
    return partner


def set_partner_verified(
    db: Session, actor: CurrentUser, partner_id: uuid.UUID, verified: bool
) -> Partner:
    """The « Vérifié » badge, granted after an admin checked the City Connector's documents."""
    partner = _load(db, actor, partner_id)
    if (partner.verified_at is not None) == verified:
        return partner
    before = _snapshot(partner)
    partner.verified_at = datetime.now(UTC) if verified else None
    partner.verified_by = actor.id if verified else None
    db.flush()
    _audit(
        db,
        actor,
        partner,
        "partner_verified" if verified else "partner_unverified",
        before=before,
        after=_snapshot(partner),
    )
    return partner


def audit_profile_change(
    db: Session, actor: CurrentUser, partner: Partner, before: dict, after: dict
) -> None:
    """Called by the profile update when an admin (not a member) edits the profile."""
    changed = {k for k in after if before.get(k) != after.get(k)}
    if not changed:
        return
    _audit(
        db,
        actor,
        partner,
        "partner_profile_edited",
        before={k: before.get(k) for k in sorted(changed)},
        after={k: after.get(k) for k in sorted(changed)},
    )


# ---- invitations ------------------------------------------------------------------------------


def _load_invitation(
    db: Session, actor: CurrentUser, partner_id: uuid.UUID, invitation_id: uuid.UUID
) -> tuple[Partner, PartnerInvitation]:
    partner = _load(db, actor, partner_id)
    invite = db.get(PartnerInvitation, invitation_id)
    if invite is None or invite.partner_id != partner.id:
        raise problem("invitation_not_found")
    return partner, invite


def remind_invitation(
    db: Session, actor: CurrentUser, partner_id: uuid.UUID, invitation_id: uuid.UUID
) -> tuple[PartnerInvitation, bool]:
    """Send the invitation again. An expired link gets a fresh expiry, same token."""
    from app.services.invitations import INVITE_TTL, send_invitation_email

    partner, invite = _load_invitation(db, actor, partner_id, invitation_id)
    if invite.status != "pending":
        raise problem("invitation_not_pending")
    if partner.status != "active":
        raise problem("invalid_partner_status")
    now = datetime.now(UTC)
    invite.reminded_at = now
    if invite.expires_at < now:
        invite.expires_at = now + INVITE_TTL
    db.flush()
    emailed = send_invitation_email(db, invite) if invite.email else False
    _audit(
        db,
        actor,
        partner,
        "partner_invitation_reminded",
        entity_type="partner_invitation",
        entity_id=invite.id,
        meta={"email": invite.email, "emailed": emailed},
    )
    return invite, emailed


def cancel_invitation(
    db: Session, actor: CurrentUser, partner_id: uuid.UUID, invitation_id: uuid.UUID
) -> PartnerInvitation:
    partner, invite = _load_invitation(db, actor, partner_id, invitation_id)
    if invite.status != "pending":
        raise problem("invitation_not_pending")
    invite.status = "revoked"
    invite.cancelled_at = datetime.now(UTC)
    db.flush()
    _audit(
        db,
        actor,
        partner,
        "partner_invitation_cancelled",
        entity_type="partner_invitation",
        entity_id=invite.id,
        before={"status": "pending"},
        after={"status": "revoked"},
        meta={"email": invite.email},
    )
    return invite


def remind_stale_invitations(db: Session, actor: CurrentUser) -> int:
    """« Relancer tout »: every pending invitation with an email and no answer for 7 days, for
    active partners in the admin's cities. Open links (no email) cannot be reminded."""
    now = datetime.now(UTC)
    rows = db.execute(
        _scoped(
            select(PartnerInvitation)
            .join(Partner, Partner.id == PartnerInvitation.partner_id)
            .where(
                _stale_invites_filter(now),
                Partner.status == "active",
                PartnerInvitation.email.is_not(None),
            ),
            actor,
        )
    ).scalars()
    count = 0
    for invite in list(rows):
        remind_invitation(db, actor, invite.partner_id, invite.id)
        count += 1
    return count


# ---- history ----------------------------------------------------------------------------------


def partner_history(db: Session, actor: CurrentUser, partner_id: uuid.UUID) -> list[dict]:
    _load(db, actor, partner_id)
    rows = db.execute(
        select(AdminAuditLog, User.email, User.display_name)
        .join(User, User.id == AdminAuditLog.admin_user_id, isouter=True)
        .where(AdminAuditLog.partner_id == partner_id)
        .order_by(AdminAuditLog.created_at.desc())
        .limit(500)
    ).all()
    return [
        {
            "id": log.id,
            "created_at": log.created_at,
            "action": log.action,
            "author_email": email,
            "author_name": name,
            "before": log.before,
            "after": log.after,
            "meta": log.meta or {},
        }
        for log, email, name in rows
    ]


# ---- other admins ------------------------------------------------------------------------------


_NOTIFY_TITLE = {
    "suspended": "Partenaire suspendu : {partner}",
    "archived": "Partenaire archivé : {partner}",
}
_NOTIFY_BODY = {
    "suspended": "{author} a suspendu le partenaire {partner} ({code}).",
    "archived": "{author} a archivé le partenaire {partner} ({code}).",
}


def _notify_other_admins(
    db: Session, actor: CurrentUser, partner: Partner, what: str, reason: str | None
) -> None:
    """Every other admin of the partner's city is told by email. Best-effort: a mail failure
    never undoes the action."""
    from app.services.notifications import create_notification, dispatch

    author = db.get(User, actor.id)
    author_label = (author.display_name or author.email) if author else "Un admin"
    ids = set(
        db.execute(
            select(UserRole.user_id).where(
                UserRole.role.in_(("admin", "super_admin")),
                (UserRole.city_id == partner.city_id) | (UserRole.city_id.is_(None)),
                UserRole.user_id != actor.id,
            )
        ).scalars()
    )
    body = _NOTIFY_BODY[what].format(
        author=author_label, partner=partner.name, code=partner.ref_code
    )
    if reason:
        body += f"\n\nMotif : {reason}"
    for uid in ids:
        user = db.get(User, uid)
        if user is None or user.status != "active":
            continue
        try:
            notif = create_notification(
                db,
                uid,
                type="admin_partner_action",
                channel="email",
                title=_NOTIFY_TITLE[what].format(partner=partner.name),
                body=body,
                payload={"partner_id": str(partner.id), "action": what},
            )
            dispatch(db, notif, user)
        except Exception:
            logger.warning("admin_partner_action_email_failed", exc_info=True)
