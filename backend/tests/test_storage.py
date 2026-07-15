from __future__ import annotations

import pytest

from app.core import config
from app.providers.storage import MinioStorageProvider, StubStorageProvider


@pytest.fixture
def split_endpoint_minio(monkeypatch):
    """The deployed shape: the API reaches MinIO over the compose network, the browser over a
    public host (`infra/compose.prod.yml`)."""
    monkeypatch.setenv("STORAGE_MODE", "real")
    monkeypatch.setenv("MINIO_ENDPOINT", "http://minio:9000")
    monkeypatch.setenv("MINIO_PUBLIC_URL", "https://s3.staging.example.fr")
    config.get_settings.cache_clear()
    yield
    config.get_settings.cache_clear()


def test_stub_storage_key_is_unique_and_namespaced() -> None:
    s = StubStorageProvider()
    k1 = s.object_key("event", "poster.png")
    k2 = s.object_key("event", "poster.png")
    assert k1 != k2  # two users uploading the same filename must not share one object
    assert k1.startswith("event/") and k1.endswith("poster.png")
    assert s.public_url(k1).endswith(k1)


def test_minio_presign_targets_the_browser_reachable_host(split_endpoint_minio) -> None:
    """The presigned PUT goes to the browser, which cannot resolve the compose-internal `minio`
    host; SigV4 binds the signature to the host, so it must be signed against MINIO_PUBLIC_URL."""
    storage = MinioStorageProvider()
    url = storage.presigned_put("avatar/abc-me.png", "image/png")
    assert url.startswith("https://s3.staging.example.fr/newhere/avatar/abc-me.png?")
    assert "minio:9000" not in url
    assert "X-Amz-Signature=" in url
    assert storage.public_url("avatar/abc-me.png") == (
        "https://s3.staging.example.fr/newhere/avatar/abc-me.png"
    )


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
