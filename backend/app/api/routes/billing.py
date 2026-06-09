"""Billing/checkout (exempt from the subscription gate, ADR-016).

Subscription + ticket checkout in stub mode return a fake Checkout URL; the dev webhook
simulator (/dev/stripe/complete) stands in for Stripe events. The real /webhooks/stripe
handler is structured but not wired.
"""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, get_current_user
from app.core.analytics import track
from app.core.config import get_settings
from app.core.problem import ProblemException
from app.db.session import get_db
from app.schemas.billing import (
    CheckoutResponse,
    DevStripeCompleteRequest,
    SubscriptionCheckoutRequest,
    TicketCheckoutRequest,
)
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
        match_opt_in=False,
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
    if not get_settings().is_stub:
        raise ProblemException(404, "not_found", "Not Found")
    if body.kind == "subscription":
        sub = complete_subscription(db, body.id)
        return {"status": sub.status, "subscription_id": str(sub.id)}
    if body.kind == "order":
        ticket = complete_order(db, body.id)
        return {"status": ticket.status, "ticket_id": str(ticket.id)}
    raise ProblemException(
        422, "invalid_kind", "Unprocessable Entity", "kind must be subscription|order."
    )


@router.post("/webhooks/stripe")
def stripe_webhook() -> dict[str, str]:
    # TODO(real): verify Stripe signature, persist payment_events/subscription_events,
    # update subscription/order/ticket state idempotently.
    return {"status": "ignored_in_stub"}
