from __future__ import annotations

from app.providers.storage import StubStorageProvider


def test_stub_storage_key_is_deterministic_and_namespaced() -> None:
    s = StubStorageProvider()
    k1 = s.object_key("event", "poster.png")
    k2 = s.object_key("event", "poster.png")
    assert k1 == k2
    assert k1.startswith("event/")
    assert s.public_url(k1).endswith(k1)


def test_presign_requires_editor_role(client, db, make_city, make_user, auth_headers):
    city = make_city()
    user = make_user("u@example.com", city_id=city.id)  # subscribed plain user
    resp = client.post(
        "/uploads/presign",
        headers=auth_headers(user),
        json={"entity_type": "event", "filename": "poster.png", "content_type": "image/png"},
    )
    assert resp.status_code == 403


def test_avatar_presign_allowed_for_any_user(client, db, make_city, make_user, auth_headers):
    """A plain authenticated user can presign their own avatar (the editor presign stays gated)."""
    city = make_city()
    user = make_user("u@example.com", city_id=city.id)
    resp = client.post(
        "/uploads/avatar-presign",
        headers=auth_headers(user),
        json={"filename": "me.png", "content_type": "image/png"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["key"].startswith("avatar/")
    assert body["upload_url"] and body["object_url"]


def test_presign_returns_urls_for_admin(client, db, make_city, make_user, grant_role, auth_headers):
    city = make_city()
    admin = make_user("admin@example.com", city_id=city.id)
    grant_role(admin, "admin", city_id=city.id)
    resp = client.post(
        "/uploads/presign",
        headers=auth_headers(admin),
        json={"entity_type": "event", "filename": "poster.png", "content_type": "image/png"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["key"].startswith("event/")
    assert body["upload_url"]
    assert body["object_url"]
