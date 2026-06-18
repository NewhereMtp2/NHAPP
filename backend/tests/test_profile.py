from __future__ import annotations

from app.db.seed import seed_categories


def test_get_profile_defaults(client, db, make_city, make_user, auth_headers):
    city = make_city()
    user = make_user("u@example.com", city_id=city.id, display_name="U")
    resp = client.get("/profile", headers=auth_headers(user))
    assert resp.status_code == 200
    body = resp.json()
    assert body["display_name"] == "U"
    assert body["locale"] == "fr"
    assert body["preferred_category_slugs"] == []


def test_patch_profile_updates_fields(client, db, make_city, make_user, auth_headers):
    seed_categories(db)
    city = make_city()
    user = make_user("u@example.com", city_id=city.id)
    resp = client.patch(
        "/profile",
        headers=auth_headers(user),
        json={
            "display_name": "Vincent",
            "avatar_url": "https://cdn.example/me.png",
            "locale": "en",
            "interests": ["live music", "natural wine"],
            "spoken_languages": ["fr", "en"],
            "preferred_category_slugs": ["concert", "networking"],
            "allow_contact_requests": False,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["display_name"] == "Vincent"
    assert body["avatar_url"] == "https://cdn.example/me.png"
    assert body["locale"] == "en"
    assert body["interests"] == ["live music", "natural wine"]
    assert set(body["preferred_category_slugs"]) == {"concert", "networking"}
    assert body["allow_contact_requests"] is False

    # Clearing the avatar with an empty string nulls it.
    cleared = client.patch("/profile", headers=auth_headers(user), json={"avatar_url": ""})
    assert cleared.json()["avatar_url"] is None


def test_patch_profile_rejects_bad_locale(client, db, make_city, make_user, auth_headers):
    city = make_city()
    user = make_user("u@example.com", city_id=city.id)
    resp = client.patch("/profile", headers=auth_headers(user), json={"locale": "de"})
    assert resp.status_code == 422
    assert resp.json()["code"] == "invalid_locale"


def test_patch_profile_rejects_unknown_category(client, db, make_city, make_user, auth_headers):
    seed_categories(db)
    city = make_city()
    user = make_user("u@example.com", city_id=city.id)
    resp = client.patch(
        "/profile",
        headers=auth_headers(user),
        json={"preferred_category_slugs": ["concert", "does-not-exist"]},
    )
    assert resp.status_code == 422
    assert resp.json()["code"] == "invalid_category"


def test_patch_profile_replaces_category_prefs(client, db, make_city, make_user, auth_headers):
    seed_categories(db)
    city = make_city()
    user = make_user("u@example.com", city_id=city.id)
    h = auth_headers(user)
    client.patch("/profile", headers=h, json={"preferred_category_slugs": ["concert", "sport"]})
    resp = client.patch("/profile", headers=h, json={"preferred_category_slugs": ["tech"]})
    assert set(resp.json()["preferred_category_slugs"]) == {"tech"}
