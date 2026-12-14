"""Versioned legal documents + partner PDFs (ADR-103)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, get_current_user
from app.core.authz import require_roles
from app.db.session import get_db
from app.schemas.legal import (
    LegalAccept,
    LegalDocumentOut,
    LegalPublish,
    LegalVersionAdmin,
    PartnerDocumentIn,
    PartnerDocumentOut,
)
from app.services import legal

router = APIRouter(tags=["legal"])
_ADMIN = ("admin", "super_admin")


@router.get("/public/legal", response_model=list[LegalDocumentOut])
def current_legal(db: Session = Depends(get_db)) -> list:
    """The CGU / CGV / privacy versions in force (footer links, sign-up checkbox)."""
    return legal.current_documents(db)


@router.post("/legal/accept", status_code=204)
def accept_legal(
    body: LegalAccept,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    legal.accept(db, user.id, body.document_ids)


@router.get("/admin/legal", response_model=list[LegalVersionAdmin])
def admin_legal(
    _: CurrentUser = Depends(require_roles(*_ADMIN)), db: Session = Depends(get_db)
) -> list:
    return legal.admin_versions(db)


@router.post("/admin/legal", response_model=LegalDocumentOut, status_code=201)
def publish_legal(
    body: LegalPublish,
    admin: CurrentUser = Depends(require_roles(*_ADMIN)),
    db: Session = Depends(get_db),
):  # type: ignore[no-untyped-def]
    """Publish a new version. With `requires_reacceptance`, every existing member is asked to
    accept it on their next visit."""
    return legal.publish_version(
        db,
        admin,
        kind=body.kind,
        title=body.title,
        url=body.url,
        summary=body.summary,
        requires_reacceptance=body.requires_reacceptance,
    )


@router.get("/partner/documents", response_model=list[PartnerDocumentOut])
def partner_documents(
    partner_id: uuid.UUID,
    event_id: uuid.UUID | None = Query(default=None),
    offer_id: uuid.UUID | None = Query(default=None),
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list:
    return legal.list_partner_documents(db, user, partner_id, event_id=event_id, offer_id=offer_id)


@router.post("/partner/documents", response_model=PartnerDocumentOut, status_code=201)
def add_partner_document(
    body: PartnerDocumentIn,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):  # type: ignore[no-untyped-def]
    return legal.add_partner_document(
        db,
        user,
        body.partner_id,
        kind=body.kind,
        title=body.title,
        url=body.url,
        event_id=body.event_id,
        offer_id=body.offer_id,
    )


@router.delete("/partner/documents/{document_id}", status_code=204)
def delete_partner_document(
    document_id: uuid.UUID,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    legal.delete_partner_document(db, user, document_id)
