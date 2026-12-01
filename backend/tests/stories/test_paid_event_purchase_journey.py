"""User stories — paid event sold via real Stripe + ticket confirmation email (ADR-058/066).

Exercised offline by mocking the Stripe SDK (PAYMENT_MODE=real): admin creates a paid event, a
buyer pays via the hosted Checkout (redirect), Stripe drives state through the signed webhook, and
the buyer receives a confirmation email — members through the notification layer, anonymous buyers
via a direct FR email.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
import stripe
from sqlalchemy import select

import app.core.config as config
import app.services.notifications as notifications
from app.db.seed import seed_categories
from app.models.notification import Notification, NotificationDelivery
from app.models.participant import EventParticipant
from app.models.payment import EventOrder
from app.providers.notifications import DeliveryResult

pytestmark = pytest.mark.story


@pytest.fixture
def real_payments(monkeypatch):
    monkeypatch.setenv("PAYMENT_MODE", "real")
    monkeypatch.setenv("STRIPE_SECRET_KEY", "sk_test_x")
    monkeypatch.setenv("STRIPE_WEBHOOK_SECRET", "whsec_x")
    config.get_settings.cache_clear()
    yield
    config.get_settings.cache_clear()


def _paid_event(client, headers, city_id, db):
    """Admin creates a published paid event; returns its first occurrence id."""
    detail = client.post(
        "/events",
        headers=headers,
        json={
            "title": "Soirée payante Stripe",
            "city_id": str(city_id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": (datetime.now(UTC) + timedelta(days=5)).isoformat(),
            "status": "published",
            "is_free": False,
            "price_cents": 1500,
            "currency": "eur",
        },
    ).json()
    return detail["occurrences"][0]["id"]


def _mock_checkout(monkeypatch):
    monkeypatch.setattr(
        stripe.checkout.Session,
        "create",
        lambda **kw: SimpleNamespace(id="cs_1", url="https://checkout.stripe.com/pay/cs_1"),
    )


def _mock_completed_webhook(monkeypatch, *, event_id: str, order_id: str):
    monkeypatch.setattr(
        stripe.Webhook,
        "construct_event",
        lambda payload, sig, secret: {
            "id": event_id,
            "type": "checkout.session.completed",
            "data": {"object": {"id": "cs_1", "mode": "payment", "client_reference_id": order_id}},
        },
    )


def test_story_admin_sells_paid_event_member_pays_and_is_confirmed(
    real_payments, client, db, make_city, make_user, grant_role, auth_headers, monkeypatch
):
    """Admin : je crée un event payant ; un membre paie via le vrai Checkout Stripe (redirection),
    le webhook signé émet le billet, et le membre reçoit son email de confirmation (ADR-058/066)."""
    seed_categories(db)
    city = make_city()
    admin = make_user("paid-stripe-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    occ_id = _paid_event(client, auth_headers(admin), city.id, db)

    member = make_user("paid-stripe-buyer@newhere.io", city_id=city.id)  # subscribed by default
    h = auth_headers(member)

    # 1. Real hosted Checkout (SDK mocked) → a Stripe-hosted redirect URL, order still pending.
    _mock_checkout(monkeypatch)
    checkout = client.post(f"/occurrences/{occ_id}/checkout", headers=h, json={}).json()
    assert checkout["checkout_url"].startswith("https://checkout.stripe.com/")
    order_id = checkout["order_id"]

    # 2. The dev simulator is OFF in real mode — Stripe drives state via the webhook.
    assert (
        client.post("/dev/stripe/complete", json={"kind": "order", "id": order_id}).status_code
        == 404
    )

    # 3. Stripe sends checkout.session.completed → webhook issues the paid admission.
    _mock_completed_webhook(monkeypatch, event_id="evt_pay_member", order_id=order_id)
    assert (
        client.post(
            "/webhooks/stripe", content=b"{}", headers={"Stripe-Signature": "sig"}
        ).status_code
        == 200
    )

    # The order is paid and a paid participant exists.
    order = db.get(EventOrder, uuid.UUID(order_id))
    assert order.status == "paid" and order.participant_id is not None
    participant = db.get(EventParticipant, order.participant_id)
    assert participant.access == "paid"

    # A localized ticket-confirmation email was created + delivered (stub transport in tests).
    notif = db.execute(
        select(Notification).where(
            Notification.user_id == member.id, Notification.type == "ticket_confirmation"
        )
    ).scalar_one()
    assert notif.channel == "email" and notif.status == "sent"
    delivery = db.execute(
        select(NotificationDelivery).where(NotificationDelivery.notification_id == notif.id)
    ).scalar_one()
    assert delivery.payload["has_html"] is True


def test_story_anonymous_buyer_is_confirmed_by_direct_email(
    real_payments, client, db, make_city, make_user, grant_role, auth_headers, monkeypatch
):
    """Acheteur anonyme (iframe public) : je paie un billet, le webhook émet l'admission et je
    reçois un email de confirmation direct (FR), sans compte ni ligne notifications (ADR-066)."""
    seed_categories(db)
    city = make_city()
    admin = make_user("paid-stripe-admin2@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    occ_id = _paid_event(client, auth_headers(admin), city.id, db)

    # Capture the direct send (anonymous path has no user → no Notification row).
    sent: list[dict] = []

    class _Recorder:
        def send(self, **kwargs):
            sent.append(kwargs)
            return DeliveryResult(
                provider="stub", provider_message_id="rec_1", status="sent", rendered={}
            )

    monkeypatch.setattr(notifications, "get_notification_provider", lambda: _Recorder())

    _mock_checkout(monkeypatch)
    order = client.post(
        f"/public/occurrences/{occ_id}/checkout",
        json={
            "adult_confirmed": True,
            "terms_accepted": True,
            "name": "Guest",
            "email": "guest-stripe@example.com",
            "match_opt_in": False,
        },
    ).json()
    order_id = order["order_id"]

    _mock_completed_webhook(monkeypatch, event_id="evt_pay_anon", order_id=order_id)
    assert (
        client.post(
            "/webhooks/stripe", content=b"{}", headers={"Stripe-Signature": "sig"}
        ).status_code
        == 200
    )

    db_order = db.get(EventOrder, uuid.UUID(order_id))
    assert db_order.status == "paid"
    participant = db.get(EventParticipant, db_order.participant_id)
    assert participant.access == "paid" and participant.user_id is None

    # The anonymous buyer got a direct confirmation email; no user-keyed Notification row.
    assert any(s["to"] == "guest-stripe@example.com" and s["channel"] == "email" for s in sent)
    assert (
        db.execute(select(Notification).where(Notification.type == "ticket_confirmation")).first()
        is None
    )


def test_story_member_gets_the_early_bird_price(db, actor, make_city, make_user, grant_role):
    """En tant que membre, j'achète un billet en prévente au tarif réduit ; une fois la date de
    prévente passée, le tarif normal s'applique (ADR-085)."""
    from datetime import UTC, datetime, timedelta

    from app.models.event import Event

    seed_categories(db)
    city = make_city()
    admin = make_user("presale-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    a = actor(admin)
    ev = a.post(
        "/events",
        {
            "title": "Presale gig",
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": (datetime.now(UTC) + timedelta(days=30)).isoformat(),
            "status": "published",
            "is_free": False,
            "price_cents": 3000,
            "currency": "eur",
            "presale_price_cents": 2000,
            "presale_until": (datetime.now(UTC) + timedelta(days=7)).isoformat(),
        },
    )
    assert ev.status_code == 201, ev.text
    slug = ev.json()["slug"]

    member = actor(make_user("presale-member@newhere.io", city_id=city.id))
    card = member.get(f"/events/{slug}").json()
    # Le prix facial reste affiché (barré côté UI), le prix payé est celui de la prévente.
    assert card["price_cents"] == 3000
    assert card["effective_price_cents"] == 2000

    occ = card["occurrences"][0]["id"]
    checkout = member.post(f"/occurrences/{occ}/checkout", {"match_opt_in": True})
    assert checkout.status_code in (200, 201), checkout.text
    order = db.execute(
        select(EventOrder).where(EventOrder.id == checkout.json()["order_id"])
    ).scalar_one()
    assert order.amount_cents == 2000

    # La prévente expire → retour au tarif normal, sans rien toucher au prix facial.
    event = db.execute(select(Event).where(Event.slug == slug)).scalar_one()
    event.presale_until = datetime.now(UTC) - timedelta(minutes=1)
    db.flush()
    later = actor(make_user("late-member@newhere.io", city_id=city.id))
    assert later.get(f"/events/{slug}").json()["effective_price_cents"] == 3000
