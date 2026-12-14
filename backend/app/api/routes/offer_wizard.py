"""Offer wizard (ADR-102): server-side drafts, writing aid, submit. Partners and admins."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, get_current_user
from app.core.analytics import track
from app.db.session import get_db
from app.schemas.offer_wizard import (
    DescribeRequest,
    Descriptions,
    OfferDraftIn,
    OfferDraftOut,
    OfferDraftSave,
    OfferDraftSubmitted,
    TranslateRequest,
    WizardSettings,
)
from app.services import offer_wizard as wizard

router = APIRouter(tags=["offer-wizard"])


@router.get("/offer-wizard/settings", response_model=WizardSettings)
def settings(
    partner_id: uuid.UUID | None = Query(default=None),
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WizardSettings:
    return WizardSettings(**wizard.wizard_settings(db, user, partner_id))


@router.get("/offer-drafts", response_model=list[OfferDraftOut])
def list_drafts(
    partner_id: uuid.UUID | None = Query(default=None),
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list:
    return wizard.list_drafts(db, user, partner_id)


@router.post("/offer-drafts", response_model=OfferDraftOut, status_code=201)
def create_draft(
    body: OfferDraftIn,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):  # type: ignore[no-untyped-def]
    draft = wizard.create_draft(db, user, body.partner_id, body.state)
    track("offer_draft_started", {"partner_id": str(body.partner_id)})
    return draft


@router.get("/offer-drafts/{draft_id}", response_model=OfferDraftOut)
def get_draft(
    draft_id: uuid.UUID,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):  # type: ignore[no-untyped-def]
    return wizard.get_draft(db, user, draft_id)


@router.put("/offer-drafts/{draft_id}", response_model=OfferDraftOut)
def save_draft(
    draft_id: uuid.UUID,
    body: OfferDraftSave,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):  # type: ignore[no-untyped-def]
    """Autosave: the wizard PUTs its whole state after each change."""
    return wizard.save_draft(db, user, draft_id, body.state)


@router.delete("/offer-drafts/{draft_id}", status_code=204)
def delete_draft(
    draft_id: uuid.UUID,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    wizard.delete_draft(db, user, draft_id)


@router.post("/offer-drafts/{draft_id}/duplicate", response_model=OfferDraftOut, status_code=201)
def duplicate_draft(
    draft_id: uuid.UUID,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):  # type: ignore[no-untyped-def]
    return wizard.duplicate_draft(db, user, draft_id)


@router.post("/offer-drafts/{draft_id}/submit", response_model=OfferDraftSubmitted)
def submit_draft(
    draft_id: uuid.UUID,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OfferDraftSubmitted:
    result = wizard.submit_draft(db, user, draft_id)
    track("offer_submitted", {"entity_type": result["entity_type"], "status": result["status"]})
    return OfferDraftSubmitted(**result)


@router.post("/offer-wizard/describe", response_model=Descriptions)
def describe(body: DescribeRequest, _: CurrentUser = Depends(get_current_user)) -> Descriptions:
    """Writing aid: keywords → FR description + EN/ES drafts the partner reviews."""
    return Descriptions(**wizard.assist_describe(body.kind, body.keywords))


@router.post("/offer-wizard/translate", response_model=Descriptions)
def translate(body: TranslateRequest, _: CurrentUser = Depends(get_current_user)) -> Descriptions:
    return Descriptions(fr=body.text, **wizard.assist_translate(body.text))
