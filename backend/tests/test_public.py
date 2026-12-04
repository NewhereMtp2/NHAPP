from __future__ import annotations

from datetime import UTC, datetime, timedelta

from sqlalchemy import select

from app.db.seed import seed_categories
from app.models.participant import EventParticipant
from app.models.payment import EventOrder


def _future(days: int = 7) -> str:
    return (datetime.now(UTC) + timedelta(days=days)).isoformat()


def _create_event(client, admin_headers, city_id, **overrides):
    body = {
        "title": overrides.pop("title", "Public event"),
        "city_id": str(city_id),
        "category_slugs": ["concert"],
        "primary_category_slug": "concert",
        "recurrence_type": "none",
        "start_at": _future(),
        "status": "published",
        **overrides,
    }
    return client.post("/events", headers=admin_headers, json=body)


def test_public_event_detail_published_only(
    client, db, make_city, make_user, grant_role, auth_headers
):
    seed_categories(db)
    city = make_city()
    admin = make_user("admin@example.com", city_id=city.id)
    grant_role(admin, "admin", city_id=city.id)
    detail = _create_event(client, auth_headers(admin), city.id).json()

    # Public surface is unauthenticated.
    resp = client.get(f"/public/events/{detail['slug']}")
    assert resp.status_code == 200
    assert resp.json()["title"] == "Public event"
    assert len(resp.json()["occurrences"]) == 1

    draft = _create_event(
        client, auth_headers(admin), city.id, title="Draft", status="draft"
    ).json()
    assert client.get(f"/public/events/{draft['slug']}").status_code == 404


def test_anonymous_register_user_id_null_and_idempotent(
    client, db, make_city, make_user, grant_role, auth_headers
):
    seed_categories(db)
    city = make_city()
    admin = make_user("admin@example.com", city_id=city.id)
    grant_role(admin, "admin", city_id=city.id)
    detail = _create_event(client, auth_headers(admin), city.id).json()
    occ_id = detail["occurrences"][0]["id"]

    body = {
        "adult_confirmed": True,
        "terms_accepted": True,
        "name": "Guest",
        "email": "guest@example.com",
        "match_opt_in": True,
        "matching_consent": True,
    }
    r1 = client.post(f"/public/occurrences/{occ_id}/register", json=body)
    assert r1.status_code == 200
    r2 = client.post(f"/public/occurrences/{occ_id}/register", json=body)  # idempotent by email
    assert r1.json()["id"] == r2.json()["id"]

    reg = db.execute(
        select(EventParticipant).where(EventParticipant.email == "guest@example.com")
    ).scalar_one()
    assert reg.user_id is None
    assert reg.is_matchable is True
    assert reg.access == "free"


def test_anonymous_register_sold_out(client, db, make_city, make_user, grant_role, auth_headers):
    seed_categories(db)
    city = make_city()
    admin = make_user("admin@example.com", city_id=city.id)
    grant_role(admin, "admin", city_id=city.id)
    detail = _create_event(client, auth_headers(admin), city.id, capacity=1).json()
    occ_id = detail["occurrences"][0]["id"]

    assert (
        client.post(
            f"/public/occurrences/{occ_id}/register",
            json={
                "adult_confirmed": True,
                "terms_accepted": True,
                "name": "A",
                "email": "a@example.com",
            },
        ).status_code
        == 200
    )
    sold = client.post(
        f"/public/occurrences/{occ_id}/register",
        json={
            "adult_confirmed": True,
            "terms_accepted": True,
            "name": "B",
            "email": "b@example.com",
        },
    )
    assert sold.status_code == 409
    assert sold.json()["code"] == "event_sold_out"


def test_anonymous_checkout_user_id_null_facial_price(
    client, db, make_city, make_user, grant_role, auth_headers
):
    seed_categories(db)
    city = make_city()
    admin = make_user("admin@example.com", city_id=city.id)
    grant_role(admin, "admin", city_id=city.id)
    detail = _create_event(
        client,
        auth_headers(admin),
        city.id,
        is_free=False,
        price_cents=1500,
        member_discount_pct=30,
        currency="eur",
    ).json()
    occ_id = detail["occurrences"][0]["id"]

    resp = client.post(
        f"/public/occurrences/{occ_id}/checkout",
        json={
            "adult_confirmed": True,
            "terms_accepted": True,
            "name": "Guest",
            "email": "guest@example.com",
        },
    )
    assert resp.status_code == 200
    # Anonymous always pays the facial price, no member discount.
    assert resp.json()["amount_cents"] == 1500
    order_id = resp.json()["order_id"]

    order = db.get(EventOrder, order_id)
    assert order.user_id is None

    # Completing the order issues an anonymous ticket.
    done = client.post("/dev/stripe/complete", json={"kind": "order", "id": order_id})
    assert done.status_code == 200
    assert done.json()["status"] == "paid"
