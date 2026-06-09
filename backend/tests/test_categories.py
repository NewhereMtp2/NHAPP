from __future__ import annotations

from app.db.seed import CATEGORY_SEED, seed_categories


def test_list_categories_returns_active_sorted(client, db, make_city, make_user, auth_headers):
    seed_categories(db)
    city = make_city()
    user = make_user("u@example.com", city_id=city.id)

    resp = client.get("/categories", headers=auth_headers(user))
    assert resp.status_code == 200
    items = resp.json()
    assert len(items) == len(CATEGORY_SEED)
    slugs = [c["slug"] for c in items]
    assert slugs[0] == "concert"  # first by sort_order
    assert "networking" in slugs


def test_categories_requires_auth(client):
    resp = client.get("/categories")
    assert resp.status_code == 401


def test_seed_categories_is_idempotent(db):
    first = seed_categories(db)
    second = seed_categories(db)
    assert len(first) == len(second) == len(CATEGORY_SEED)
