"""Internal machine-to-machine endpoints (internal key, not subscription-gated).

Ingestion entry point (ADR-036) + worker triggers (embeddings, pending notifications).
"""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import require_internal
from app.db.session import get_db
from app.providers.vectors import VectorIndex, get_vector_index
from app.schemas.ingestion import IngestRawRequest, IngestRequest, ScrapedEventResponse
from app.services.commission_invoices import run_monthly_invoices
from app.services.ingestion import (
    ingest_candidates,
    run_due_sources,
    run_source,
    structure_candidate,
)
from app.services.matching import run_match_prompt_sweep
from app.services.notifications import send_pending
from app.services.occurrences import extend_recurring_horizon
from app.services.payouts import run_due_payouts
from app.services.recommendations import send_weekly_recommendations
from app.services.subscriptions import lapse_expired_subscriptions
from app.workers.embedding import embed_published_events

router = APIRouter(tags=["internal"], dependencies=[Depends(require_internal)])


@router.post("/internal/scraped-events", response_model=list[ScrapedEventResponse])
def post_scraped_events(
    body: IngestRequest,
    db: Session = Depends(get_db),
    index: VectorIndex = Depends(get_vector_index),
) -> list[ScrapedEventResponse]:
    rows = ingest_candidates(db, body.source_id, body.candidates, index)
    return [ScrapedEventResponse.from_row(r) for r in rows]


@router.post("/internal/scraped-events/raw", response_model=list[ScrapedEventResponse])
def post_raw_scraped_events(
    body: IngestRawRequest,
    db: Session = Depends(get_db),
    index: VectorIndex = Depends(get_vector_index),
) -> list[ScrapedEventResponse]:
    """Structure unstructured source items via the LLM seam (ADR-054), then run the normal
    ingestion pipeline (dedup + review queue). For sources that can't pre-normalize (HTML)."""
    candidates = [structure_candidate(item) for item in body.items]
    rows = ingest_candidates(db, body.source_id, candidates, index)
    return [ScrapedEventResponse.from_row(r) for r in rows]


@router.post("/internal/sources/{source_id}/run", response_model=list[ScrapedEventResponse])
def post_run_source(
    source_id: uuid.UUID,
    db: Session = Depends(get_db),
    index: VectorIndex = Depends(get_vector_index),
) -> list[ScrapedEventResponse]:
    """Run one ingestion source (ADR-036): adapter.fetch → LLM categorize → dedup + review queue."""
    rows = run_source(db, source_id, index)
    return [ScrapedEventResponse.from_row(r) for r in rows]


@router.post("/internal/sources/run-due")
def post_run_due_sources(
    db: Session = Depends(get_db),
    index: VectorIndex = Depends(get_vector_index),
) -> dict[str, list[dict]]:
    """Run every active source whose cron `schedule` is due (ADR-036). Driven by a deploy-managed
    systemd timer ticking daily; the weekly cadence lives in each source's `schedule`."""
    return {"ran": run_due_sources(db, index)}


@router.post("/internal/embeddings/run")
def run_embeddings(
    db: Session = Depends(get_db),
    index: VectorIndex = Depends(get_vector_index),
) -> dict[str, int]:
    return {"embedded": embed_published_events(db, index)}


@router.post("/internal/notifications/send-pending")
def run_send_pending(db: Session = Depends(get_db)) -> dict[str, int]:
    return {"sent": send_pending(db)}


@router.post("/internal/match-prompts/run")
def run_match_prompts(db: Session = Depends(get_db)) -> dict[str, int]:
    """Auto post-event match prompt sweep (ADR-050). Pinged daily by a deploy-time cron/systemd."""
    return run_match_prompt_sweep(db)


@router.post("/internal/journey-reminders/run")
def run_journey(db: Session = Depends(get_db)) -> dict[str, int]:
    """Arrival-journey reminders M2/M3/M5/M6 + waitlist (ADR-094). Pinged hourly, daytime."""
    from app.services.journey_reminders import run_journey_reminders

    return run_journey_reminders(db)


@router.post("/internal/organiser-recaps/run")
def run_recaps(db: Session = Depends(get_db)) -> dict[str, int]:
    """The organisers' D-1 list of registered people (ADR-101). Pinged hourly."""
    from app.services.event_emails import run_organiser_recaps

    return run_organiser_recaps(db)


@router.post("/internal/occurrences/extend-horizon")
def run_extend_horizon(db: Session = Depends(get_db)) -> dict[str, int]:
    """Roll the recurring-occurrence horizon forward (ADR-031). Pinged weekly by a cron."""
    return extend_recurring_horizon(db)


@router.post("/internal/recommendations/send")
def run_recommendation_digest(
    db: Session = Depends(get_db),
    index: VectorIndex = Depends(get_vector_index),
) -> dict[str, int]:
    """Weekly recommendation digest (ADR-051). Pinged weekly by a deploy-time cron/systemd."""
    return send_weekly_recommendations(db, index)


@router.post("/internal/subscriptions/lapse")
def run_lapse_subscriptions(db: Session = Depends(get_db)) -> dict[str, int]:
    """Close out subscriptions whose paid period has run out (ADR-081). Pinged daily.

    In real mode Stripe's `customer.subscription.deleted` does this; nothing did in stub mode,
    so rows accumulated reading "active" with a period end weeks in the past."""
    return {"lapsed": lapse_expired_subscriptions(db)}


@router.post("/internal/payouts/run")
def run_payouts(db: Session = Depends(get_db)) -> dict:
    """Pay partners the net of their sales whose date ended `payout_delay_days` ago (ADR-108).
    Idempotent; driven by a daily systemd timer."""
    return run_due_payouts(db)


@router.post("/internal/commission-invoices/run")
def run_commission_invoices(db: Session = Depends(get_db)) -> dict:
    """Invoice each partner for last month's fees, and credit fees given back after refunds
    (ADR-109). Idempotent; driven by a monthly systemd timer."""
    return run_monthly_invoices(db)
