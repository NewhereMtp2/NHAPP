"""Versioned legal documents + acceptances, and partners' own PDFs (ADR-103)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.errors import problem
from app.core.logging import get_logger
from app.models.legal import (
    LEGAL_KINDS,
    PARTNER_DOC_KINDS,
    LegalAcceptance,
    LegalDocument,
    PartnerDocument,
)
from app.models.user import User

logger = get_logger("app.legal")

# What a member accepts by ticking « J'accepte les CGU » (sign-up) or the guest consent box.
SIGNUP_KINDS = ("cgu", "cgv")


# ---- New Here's legal documents --------------------------------------------------------------


def current_documents(db: Session) -> list[LegalDocument]:
    """The version in force of each kind (its latest)."""
    latest = (
        select(LegalDocument.kind, func.max(LegalDocument.version).label("v"))
        .group_by(LegalDocument.kind)
        .subquery()
    )
    return list(
        db.execute(
            select(LegalDocument)
            .join(
                latest,
                (LegalDocument.kind == latest.c.kind) & (LegalDocument.version == latest.c.v),
            )
            .order_by(LegalDocument.kind)
        ).scalars()
    )


def record_acceptance(
    db: Session,
    *,
    context: str,
    user_id: uuid.UUID | None = None,
    email: str | None = None,
    kinds: tuple[str, ...] = SIGNUP_KINDS,
) -> None:
    """Record that a member (or a guest, by email) accepted the versions currently in force."""
    for doc in current_documents(db):
        if doc.kind in kinds:
            db.add(
                LegalAcceptance(
                    document_id=doc.id,
                    user_id=user_id,
                    email=(email or "").strip().lower() or None,
                    context=context,
                )
            )
    db.flush()


def pending_for(db: Session, user: User) -> list[LegalDocument]:
    """Current versions flagged « nouvelle acceptation requise » that this member has not
    accepted yet. Only versions published after the member joined: a newcomer accepted the
    current text at sign-up."""
    out = []
    for doc in current_documents(db):
        if not doc.requires_reacceptance:
            continue
        if user.created_at and doc.published_at <= user.created_at:
            continue
        accepted = db.execute(
            select(LegalAcceptance.id).where(
                LegalAcceptance.document_id == doc.id, LegalAcceptance.user_id == user.id
            )
        ).first()
        if accepted is None:
            out.append(doc)
    return out


def accept(db: Session, user_id: uuid.UUID, document_ids: list[uuid.UUID]) -> None:
    current = {d.id for d in current_documents(db)}
    for doc_id in document_ids:
        if doc_id not in current:
            raise problem("legal_document_outdated")
        already = db.execute(
            select(LegalAcceptance.id).where(
                LegalAcceptance.document_id == doc_id, LegalAcceptance.user_id == user_id
            )
        ).first()
        if already is None:
            db.add(LegalAcceptance(document_id=doc_id, user_id=user_id, context="reaccept"))
    db.flush()


def publish_version(
    db: Session,
    admin: CurrentUser,
    *,
    kind: str,
    title: str,
    url: str,
    summary: str | None,
    requires_reacceptance: bool,
) -> LegalDocument:
    if kind not in LEGAL_KINDS:
        raise problem("invalid_legal_document", "Unknown document kind.")
    if not url.startswith(("https://", "http://")):
        raise problem("invalid_legal_document", "The document needs a link.")
    last = db.scalar(select(func.max(LegalDocument.version)).where(LegalDocument.kind == kind))
    doc = LegalDocument(
        kind=kind,
        version=(last or 0) + 1,
        title=title.strip() or kind.upper(),
        url=url.strip(),
        summary=(summary or "").strip() or None,
        requires_reacceptance=requires_reacceptance,
        published_by=admin.id,
        published_at=datetime.now(UTC),
    )
    db.add(doc)
    db.flush()
    from app.services.audit import record_audit

    record_audit(
        db,
        admin_user_id=admin.id,
        action="legal_version_published",
        entity_type="legal_document",
        entity_id=doc.id,
        meta={"kind": kind, "version": doc.version, "reaccept": requires_reacceptance},
    )
    return doc


def admin_versions(db: Session) -> list[dict]:
    """Every version, newest first, with how many acceptances each has collected."""
    counts = dict(
        db.execute(
            select(LegalAcceptance.document_id, func.count()).group_by(LegalAcceptance.document_id)
        ).all()
    )
    current = {d.id for d in current_documents(db)}
    rows = db.execute(
        select(LegalDocument).order_by(LegalDocument.kind, LegalDocument.version.desc())
    ).scalars()
    return [
        {
            "id": d.id,
            "kind": d.kind,
            "version": d.version,
            "title": d.title,
            "url": d.url,
            "summary": d.summary,
            "requires_reacceptance": d.requires_reacceptance,
            "published_at": d.published_at,
            "is_current": d.id in current,
            "acceptances": counts.get(d.id, 0),
        }
        for d in rows
    ]


# ---- partner documents -----------------------------------------------------------------------


def _check_target(
    db: Session,
    partner_id: uuid.UUID,
    event_id: uuid.UUID | None,
    offer_id: uuid.UUID | None,
) -> None:
    from app.models.event import Event
    from app.models.offer import Offer

    if event_id and offer_id:
        raise problem("invalid_partner_document", "An event or an offer, not both.")
    if event_id:
        event = db.get(Event, event_id)
        if event is None or event.partner_id != partner_id:
            raise problem("event_not_found")
    if offer_id:
        offer = db.get(Offer, offer_id)
        if offer is None or offer.partner_id != partner_id:
            raise problem("offer_not_found")


def list_partner_documents(
    db: Session,
    user: CurrentUser,
    partner_id: uuid.UUID,
    *,
    event_id: uuid.UUID | None = None,
    offer_id: uuid.UUID | None = None,
) -> list[PartnerDocument]:
    from app.services.partner import get_managed_partner

    get_managed_partner(db, user, partner_id)
    q = select(PartnerDocument).where(PartnerDocument.partner_id == partner_id)
    q = q.where(
        PartnerDocument.event_id == event_id if event_id else PartnerDocument.event_id.is_(None)
    )
    q = q.where(
        PartnerDocument.offer_id == offer_id if offer_id else PartnerDocument.offer_id.is_(None)
    )
    return list(db.execute(q.order_by(PartnerDocument.created_at)).scalars())


def add_partner_document(
    db: Session,
    user: CurrentUser,
    partner_id: uuid.UUID,
    *,
    kind: str,
    title: str,
    url: str,
    event_id: uuid.UUID | None = None,
    offer_id: uuid.UUID | None = None,
) -> PartnerDocument:
    from app.services.partner import get_managed_partner

    get_managed_partner(db, user, partner_id)
    if kind not in PARTNER_DOC_KINDS:
        raise problem("invalid_partner_document", "Unknown document kind.")
    if not url.startswith(("https://", "http://")) or not url.lower().split("?")[0].endswith(
        ".pdf"
    ):
        raise problem("invalid_partner_document", "A PDF file is expected.")
    _check_target(db, partner_id, event_id, offer_id)
    doc = PartnerDocument(
        partner_id=partner_id,
        event_id=event_id,
        offer_id=offer_id,
        kind=kind,
        title=title.strip()[:120] or kind,
        url=url,
    )
    db.add(doc)
    db.flush()
    return doc


def delete_partner_document(db: Session, user: CurrentUser, document_id: uuid.UUID) -> None:
    from app.services.partner import get_managed_partner

    doc = db.get(PartnerDocument, document_id)
    if doc is None:
        raise problem("partner_document_not_found")
    get_managed_partner(db, user, doc.partner_id)
    db.delete(doc)
    db.flush()


def documents_for(
    db: Session,
    partner_id: uuid.UUID | None,
    *,
    event_id: uuid.UUID | None = None,
    offer_id: uuid.UUID | None = None,
) -> list[PartnerDocument]:
    """What a member sees on an event / offer: its specific documents, plus the partner's
    defaults for every kind the event/offer does not override (spec: an event can carry its own
    CGV when the partner's standard ones do not fit)."""
    if partner_id is None:
        return []
    rows = list(
        db.execute(
            select(PartnerDocument)
            .where(PartnerDocument.partner_id == partner_id)
            .order_by(PartnerDocument.created_at)
        ).scalars()
    )
    specific = [
        d
        for d in rows
        if (event_id and d.event_id == event_id) or (offer_id and d.offer_id == offer_id)
    ]
    overridden = {d.kind for d in specific if d.kind != "other"}
    defaults = [
        d for d in rows if d.event_id is None and d.offer_id is None and d.kind not in overridden
    ]
    return specific + defaults
