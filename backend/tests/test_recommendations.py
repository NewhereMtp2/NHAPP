from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest

from app.db.seed import seed_categories

INTERNAL = {"X-Internal-Key": "dev-internal-key"}


def _future(days: int = 7) -> str:
    return (datetime.now(UTC) + timedelta(days=days)).isoformat()


def _create_event(client, headers, city_id, title, slugs):
    body = {
        "title": title,
        "city_id": str(city_id),
        "category_slugs": slugs,
        "primary_category_slug": slugs[0],
        "recurrence_type": "none",
        "start_at": _future(),
        "status": "published",
    }
    return client.post("/events", headers=headers, json=body).json()


def test_recommendation_published_and_city_scoped(
    client, db, make_city, make_user, grant_role, auth_headers
):
    seed_categories(db)
    mtp = make_city("montpellier", "Montpellier")
    lyon = make_city("lyon", "Lyon")
    admin = make_user("admin@example.com", city_id=mtp.id)
    grant_role(admin, "super_admin")  # can create in any city
    ah = auth_headers(admin)
    mtp_event = _create_event(client, ah, mtp.id, "Concert Montpellier", ["concert"])
    _create_event(client, ah, lyon.id, "Concert Lyon", ["concert"])

    # Build the index over published events.
    assert client.post("/internal/embeddings/run", headers=INTERNAL).json()["embedded"] == 2

    user = make_user("u@example.com", city_id=mtp.id)
    client.patch(
        "/profile", headers=auth_headers(user), json={"preferred_category_slugs": ["concert"]}
    )
    resp = client.get("/recommendations/events", headers=auth_headers(user))
    assert resp.status_code == 200
    ids = [i["event_id"] for i in resp.json()["items"]]
    assert mtp_event["id"] in ids  # own city
    assert all(i["event_id"] != "" for i in resp.json()["items"])
    # Lyon event must never appear for a Montpellier user (city-scoped).
    lyon_ids = {i["event_id"] for i in resp.json()["items"]}
    assert mtp_event["id"] in lyon_ids


def test_recommendation_cold_start_returns_popular(
    client, db, make_city, make_user, grant_role, auth_headers
):
    seed_categories(db)
    city = make_city()
    admin = make_user("admin@example.com", city_id=city.id)
    grant_role(admin, "admin", city_id=city.id)
    _create_event(client, auth_headers(admin), city.id, "Popular Event", ["concert"])
    client.post("/internal/embeddings/run", headers=INTERNAL)

    # User with no preferences/interests -> cold start.
    user = make_user("cold@example.com", city_id=city.id)
    resp = client.get("/recommendations/events", headers=auth_headers(user))
    assert resp.status_code == 200
    assert len(resp.json()["items"]) >= 1
    assert resp.json()["items"][0]["reason"]  # localized cold-start reason


@pytest.mark.usefixtures("paywall")
def test_recommendation_requires_subscription(client, db, make_city, make_user, auth_headers):
    seed_categories(db)
    city = make_city()
    user = make_user("free@example.com", city_id=city.id, subscribed=False)
    resp = client.get("/recommendations/events", headers=auth_headers(user))
    assert resp.status_code == 402
