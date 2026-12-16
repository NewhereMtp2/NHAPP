"""Real Stripe webhook handling (ADR-008).

Verifies the signature, dedupes by `stripe_event_id` (the *_events tables), and on
`checkout.session.completed` finalizes the subscription or ticket order by REUSING the same
`complete_subscription()` / `complete_order()` the stub dev-webhook calls. On
`customer.subscription.deleted` (cancel-at-period-end reaching the period boundary, ADR-059) it
ends the subscription. Renewal events are still deferred.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import problem
from app.core.logging import get_logger
from app.models.payment import PaymentEvent
from app.models.subscription import SubscriptionEvent
from app.services.subscriptions import complete_subscription, mark_subscription_ended
from app.services.tickets import complete_order

logger = get_logger("app.stripe_webhook")


def verify_event(payload: bytes, signature: str, secret: str | None = None) -> Any:
    """Verify and parse a Stripe webhook payload; raise a 400 problem on a bad signature.
    `secret` defaults to the platform endpoint's; Connect events use their own (ADR-105)."""
    import stripe

    secret = secret or get_settings().stripe_webhook_secret
    try:
        return stripe.Webhook.construct_event(payload, signature, secret)
    except (ValueError, stripe.SignatureVerificationError) as exc:
        raise problem("invalid_webhook_signature") from exc


def _as_dict(obj: Any) -> dict:
    """Normalize a Stripe payload object to a plain dict. The real SDK returns a `StripeObject`
    (no `dict.get`, only `.to_dict()`); our tests pass plain dicts. Handle both (ADR-058)."""
    if isinstance(obj, dict):
        return obj
    to_dict = getattr(obj, "to_dict", None)
    return to_dict() if callable(to_dict) else dict(obj)


def handle_event(db: Session, event: Any) -> None:
    """Process a verified Stripe event. Idempotent: a replayed event id is a no-op."""
    event_id = str(event["id"])
    event_type = str(event["type"])

    if event_type == "customer.subscription.deleted":
        _handle_subscription_deleted(db, event_id, event_type, _as_dict(event["data"]["object"]))
        return
    if event_type != "checkout.session.completed":
        return  # renewal events deferred

    session = _as_dict(event["data"]["object"])
    reference = session.get("client_reference_id")
    if not reference:
        return
    payload = {
        "session_id": session.get("id"),
        "mode": session.get("mode"),
        "client_reference_id": reference,
        "customer": session.get("customer"),
        "subscription": session.get("subscription"),
    }

    if session.get("mode") == "subscription":
        if _seen(db, SubscriptionEvent, event_id):
            return
        sub = complete_subscription(db, uuid.UUID(reference))
        if session.get("customer"):
            sub.stripe_customer_id = session["customer"]
        if session.get("subscription"):
            sub.stripe_subscription_id = session["subscription"]
        db.add(
            SubscriptionEvent(
                subscription_id=sub.id,
                stripe_event_id=event_id,
                event_type=event_type,
                payload=payload,
            )
        )
    else:
        if _seen(db, PaymentEvent, event_id):
            return
        payment_intent = session.get("payment_intent")
        complete_order(
            db,
            uuid.UUID(reference),
            payment_intent_id=payment_intent if isinstance(payment_intent, str) else None,
        )
        _settle_fee(db, uuid.UUID(reference))
        db.add(
            PaymentEvent(
                stripe_event_id=event_id,
                event_type=event_type,
                payload=payload,
                processed_at=datetime.now(UTC),
            )
        )
    db.flush()
    logger.info(
        "stripe_event_processed",
        extra={"extra_fields": {"event_id": event_id, "type": event_type, "reference": reference}},
    )


def _settle_fee(db: Session, order_id: uuid.UUID) -> None:
    """Partner sale: true New Here's fee up to Stripe's actual fee now (ADR-110). Best effort —
    the payout and invoice runs catch up whatever isn't settled here."""
    from app.models.payment import EventOrder
    from app.services.payment_fees import settle_payment_fee

    order = db.get(EventOrder, order_id)
    if order is None or not order.stripe_account_id:
        return
    try:
        settle_payment_fee(db, order)
    except Exception as exc:
        logger.warning(
            "payment_fee_settle_failed",
            extra={"extra_fields": {"order_id": str(order_id), "error": str(exc)}},
        )


def _handle_subscription_deleted(db: Session, event_id: str, event_type: str, obj: dict) -> None:
    """End the subscription when its paid period closes (cancel-at-period-end, ADR-059)."""
    if _seen(db, SubscriptionEvent, event_id):
        return
    stripe_subscription_id = obj.get("id")
    if not stripe_subscription_id:
        return
    sub = mark_subscription_ended(db, str(stripe_subscription_id))
    if sub is None:
        return
    db.add(
        SubscriptionEvent(
            subscription_id=sub.id,
            stripe_event_id=event_id,
            event_type=event_type,
            payload={"subscription": stripe_subscription_id},
        )
    )
    db.flush()
    logger.info(
        "stripe_event_processed",
        extra={"extra_fields": {"event_id": event_id, "type": event_type}},
    )


def _seen(db: Session, model: type[PaymentEvent] | type[SubscriptionEvent], event_id: str) -> bool:
    return (
        db.execute(select(model).where(model.stripe_event_id == event_id)).scalar_one_or_none()
        is not None
    )
