from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest

from app.db.seed import seed_categories
from app.models.promo import PromoCode

# These tests exercise the ADR-016 paywall itself, which the beta free tier lifts (ADR-090).
pytestmark = pytest.mark.usefixtures("paywall")


def _future(days: int = 7) -> str:
    return (datetime.now(UTC) + timedelta(days=days)).isoformat()


def _create_paid_event(client, admin_headers, city_id, **overrides):
    body = {
        "title": overrides.pop("title", "Gala payant"),
        "city_id": str(city_id),
        "category_slugs": ["concert"],
        "primary_category_slug": "concert",
        "recurrence_type": "none",
        "start_at": _future(),
        "status": "published",
        "is_free": False,
        "price_cents": 1000,
        "member_discount_pct": 20,
        "currency": "eur",
        **overrides,
    }
    return client.post("/events", headers=admin_headers, json=body)


def test_gate_blocks_non_subscriber(client, db, make_city, make_user, auth_headers):
    seed_categories(db)
    city = make_city()
    user = make_user("free@example.com", city_id=city.id, subscribed=False)
    resp = client.get("/events", headers=auth_headers(user))
    assert resp.status_code == 402
    assert resp.json()["code"] == "subscription_required"


def test_subscription_checkout_then_complete_unlocks(
    client, db, make_city, make_user, auth_headers
):
    seed_categories(db)
    city = make_city()
    user = make_user("buyer@example.com", city_id=city.id, subscribed=False)
    h = auth_headers(user)

    # Checkout endpoint is reachable without a subscription (gate exemption).
    checkout = client.post(
        "/billing/create-subscription-checkout", headers=h, json={"plan": "monthly"}
    )
    assert checkout.status_code == 200
    sub_id = checkout.json()["subscription_id"]
    assert checkout.json()["checkout_url"].startswith("https://stub.checkout.local/")

    # Still gated before completion.
    assert client.get("/events", headers=h).status_code == 402

    done = client.post("/dev/stripe/complete", json={"kind": "subscription", "id": sub_id})
    assert done.status_code == 200
    assert done.json()["status"] == "active"

    # Unlocked.
    assert client.get("/events", headers=h).status_code == 200


def test_member_discount_applied(client, db, make_city, make_user, grant_role, auth_headers):
    seed_categories(db)
    city = make_city()
    admin = make_user("admin@example.com", city_id=city.id)
    grant_role(admin, "admin", city_id=city.id)
    detail = _create_paid_event(client, auth_headers(admin), city.id).json()
    occ_id = detail["occurrences"][0]["id"]

    subscriber = make_user("sub@example.com", city_id=city.id)  # subscribed by default
    resp = client.post(f"/occurrences/{occ_id}/checkout", headers=auth_headers(subscriber), json={})
    assert resp.status_code == 200
    assert resp.json()["amount_cents"] == 800  # 1000 - 20%


def test_promo_stacks_on_member_discount(
    client, db, make_city, make_user, grant_role, auth_headers
):
    seed_categories(db)
    city = make_city()
    admin = make_user("admin@example.com", city_id=city.id)
    grant_role(admin, "admin", city_id=city.id)
    detail = _create_paid_event(client, auth_headers(admin), city.id).json()
    occ_id = detail["occurrences"][0]["id"]

    db.add(
        PromoCode(
            code="STACK10",
            kind="event_payment",
            discount_type="percent",
            discount_value=10,
            status="active",
            stripe_coupon_id="coupon_stub",
        )
    )
    db.flush()

    subscriber = make_user("sub@example.com", city_id=city.id)
    resp = client.post(
        f"/occurrences/{occ_id}/checkout",
        headers=auth_headers(subscriber),
        json={"promo_code": "STACK10"},
    )
    assert resp.status_code == 200
    assert resp.json()["amount_cents"] == 720  # (1000 - 20%) then - 10%


def test_expired_promo_refused(client, db, make_city, make_user, grant_role, auth_headers):
    seed_categories(db)
    city = make_city()
    admin = make_user("admin@example.com", city_id=city.id)
    grant_role(admin, "admin", city_id=city.id)
    detail = _create_paid_event(client, auth_headers(admin), city.id).json()
    occ_id = detail["occurrences"][0]["id"]

    db.add(
        PromoCode(
            code="OLD",
            kind="event_payment",
            discount_type="percent",
            discount_value=50,
            status="active",
            valid_until=datetime.now(UTC) - timedelta(days=1),
        )
    )
    db.flush()
    subscriber = make_user("sub@example.com", city_id=city.id)
    resp = client.post(
        f"/occurrences/{occ_id}/checkout",
        headers=auth_headers(subscriber),
        json={"promo_code": "OLD"},
    )
    assert resp.status_code == 422
    assert resp.json()["code"] == "promo_expired"


def test_health_reachable_without_subscription(client):
    assert client.get("/health").status_code == 200
