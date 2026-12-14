"""Billing/checkout (exempt from the subscription gate, ADR-016).

Subscription + ticket checkout in stub mode return a fake Checkout URL; the dev webhook
simulator (/dev/stripe/complete) stands in for Stripe events. The real /webhooks/stripe
handler is structured but not wired.
"""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, get_current_user
from app.core.analytics import track
from app.core.config import get_settings
from app.core.errors import problem
from app.db.session import get_db
from app.schemas.billing import (
    CheckoutResponse,
    DevStripeCompleteRequest,
    SubscriptionCheckoutRequest,
    TicketCheckoutRequest,
)
from app.services.stripe_webhook import handle_event, verify_event
from app.services.subscriptions import (
    complete_subscription,
    create_subscription_checkout,
    has_active_subscription,
)
from app.services.tickets import complete_order, create_ticket_order

router = APIRouter(tags=["billing"])


@router.post("/billing/create-subscription-checkout", response_model=CheckoutResponse)
def create_subscription_checkout_endpoint(
    body: SubscriptionCheckoutRequest,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CheckoutResponse:
    sub, session = create_subscription_checkout(db, current_user.id, body.plan, body.promo_code)
    track("subscription_checkout_created", {"plan": body.plan})
    return CheckoutResponse(
        checkout_url=session.url, session_id=session.session_id, subscription_id=sub.id
    )


@router.post("/occurrences/{occurrence_id}/checkout", response_model=CheckoutResponse)
def ticket_checkout(
    occurrence_id: uuid.UUID,
    body: TicketCheckoutRequest,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CheckoutResponse:
    is_subscriber = has_active_subscription(db, current_user.id)
    order, session = create_ticket_order(
        db,
        occurrence_id,
        user_id=current_user.id,
        email=current_user.email,
        holder_name=current_user.display_name,
        match_opt_in=body.match_opt_in,
        is_subscriber=is_subscriber,
        promo_code=body.promo_code,
    )
    track("ticket_checkout_created", {"occurrence_id": str(occurrence_id)})
    return CheckoutResponse(
        checkout_url=session.url,
        session_id=session.session_id,
        order_id=order.id,
        amount_cents=order.amount_cents,
    )


@router.post("/dev/stripe/complete")
def dev_stripe_complete(
    body: DevStripeCompleteRequest, db: Session = Depends(get_db)
) -> dict[str, str]:
    """Stub-only: simulate the Stripe webhook to activate a subscription or issue a ticket."""
    if get_settings().payment_is_real:
        raise problem("not_found")
    if body.kind == "subscription":
        sub = complete_subscription(db, body.id)
        return {"status": sub.status, "subscription_id": str(sub.id)}
    if body.kind == "order":
        participant = complete_order(db, body.id)
        return {"status": "paid", "participant_id": str(participant.id)}
    raise problem("invalid_kind")


@router.post("/webhooks/stripe")
async def stripe_webhook(request: Request, db: Session = Depends(get_db)) -> dict[str, str]:
    """Real Stripe events (no auth; verified by signature). Idempotent per event id.

    The stub path uses /dev/stripe/complete instead; in real mode Stripe calls this endpoint.
    """
    payload = await request.body()
    event = verify_event(payload, request.headers.get("Stripe-Signature", ""))
    handle_event(db, event)
    return {"status": "ok"}


@router.post("/webhooks/stripe/connect")
async def stripe_connect_webhook(request: Request, db: Session = Depends(get_db)) -> dict[str, str]:
    """Events from partners' connected accounts (ADR-105): `account.updated` mirrors the
    partner's onboarding status. Verified with the Connect endpoint's own secret."""
    from app.core.config import get_settings
    from app.services.stripe_connect import handle_connect_event

    payload = await request.body()
    event = verify_event(
        payload,
        request.headers.get("Stripe-Signature", ""),
        get_settings().stripe_connect_webhook_secret or None,
    )
    handle_connect_event(db, event)
    return {"status": "ok"}
