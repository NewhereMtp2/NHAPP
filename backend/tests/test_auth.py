from __future__ import annotations

import uuid

import jwt
import pytest
from fastapi.testclient import TestClient

from app.providers.auth import GoTrueAuthProvider, StubAuthProvider, TokenError


def _gotrue_token(secret: str, *, sub: str, aud: str = "authenticated", email: str = "g@ex.io"):
    return jwt.encode({"sub": sub, "aud": aud, "email": email}, secret, algorithm="HS256")


def test_gotrue_provider_verifies_valid_token() -> None:
    provider = GoTrueAuthProvider("s3cret", "authenticated")
    token = _gotrue_token("s3cret", sub=str(uuid.uuid4()))
    claims = provider.verify_token(token)
    assert claims["aud"] == "authenticated"


def test_gotrue_provider_rejects_wrong_secret() -> None:
    provider = GoTrueAuthProvider("right", "authenticated")
    token = _gotrue_token("wrong", sub=str(uuid.uuid4()))
    with pytest.raises(TokenError):
        provider.verify_token(token)


def test_gotrue_provider_rejects_wrong_audience() -> None:
    provider = GoTrueAuthProvider("s3cret", "authenticated")
    token = _gotrue_token("s3cret", sub=str(uuid.uuid4()), aud="anon")
    with pytest.raises(TokenError):
        provider.verify_token(token)


def test_auth_sync_provisions_user(client: TestClient, make_city) -> None:
    from app.core.config import get_settings

    city = make_city()  # the active city (ADR-057) provisioning auto-assigns to

    # A token for an identity that has no public.users row yet (as after a GoTrue signup).
    token = StubAuthProvider(get_settings().jwt_secret).issue_token(uuid.uuid4(), "new@ex.io")
    headers = {"Authorization": f"Bearer {token}"}

    resp = client.post(
        "/auth/sync", headers=headers, json={"adult_confirmed": True, "terms_accepted": True}
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["email"] == "new@ex.io"
    assert body["display_name"] == "new"  # local part of the email
    assert body["roles"] == ["user"]
    assert body["city_id"] == str(city.id)  # auto-assigned to the active city

    # Idempotent + the user is now usable via /me.
    again = client.post("/auth/sync", headers=headers)
    assert again.json()["id"] == body["id"]
    me = client.get("/me", headers=headers)
    assert me.status_code == 200


def test_auth_sync_requires_token(client: TestClient) -> None:
    assert client.post("/auth/sync").status_code == 401


def test_get_auth_provider_respects_auth_mode(monkeypatch) -> None:
    from app.core.config import get_settings
    from app.providers.auth import DevAuthProvider, GoTrueAuthProvider, get_auth_provider

    settings = get_settings()
    monkeypatch.setattr(settings, "auth_mode", "real")
    assert isinstance(get_auth_provider(), GoTrueAuthProvider)
    # Dev (default/stub) accepts both GoTrue and /dev/login stub tokens.
    monkeypatch.setattr(settings, "auth_mode", "stub")
    assert isinstance(get_auth_provider(), DevAuthProvider)


def test_dev_auth_provider_accepts_both_token_kinds() -> None:
    import uuid

    import jwt

    from app.core.config import get_settings
    from app.providers.auth import DevAuthProvider, StubAuthProvider

    s = get_settings()
    dev = DevAuthProvider(s.jwt_secret, s.gotrue_jwt_secret, s.gotrue_jwt_aud)
    # stub token (no aud)
    stub_tok = StubAuthProvider(s.jwt_secret).issue_token(uuid.uuid4(), "a@b.io")
    assert dev.verify_token(stub_tok)["email"] == "a@b.io"
    # GoTrue-shaped token (aud=authenticated)
    gotrue_tok = jwt.encode(
        {"sub": str(uuid.uuid4()), "aud": s.gotrue_jwt_aud, "email": "g@h.io"},
        s.gotrue_jwt_secret,
        algorithm="HS256",
    )
    assert dev.verify_token(gotrue_tok)["email"] == "g@h.io"


def test_dev_login_then_me(client: TestClient, make_city, make_user) -> None:
    city = make_city()
    make_user("vincent@example.com", city_id=city.id, display_name="Vincent")

    resp = client.post("/dev/login", json={"email": "vincent@example.com"})
    assert resp.status_code == 200
    token = resp.json()["access_token"]

    me = client.get("/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    body = me.json()
    assert body["email"] == "vincent@example.com"
    assert body["display_name"] == "Vincent"
    assert body["roles"] == ["user"]
    assert body["city_id"] == str(city.id)


def test_dev_login_unknown_email(client: TestClient) -> None:
    resp = client.post("/dev/login", json={"email": "nobody@example.com"})
    assert resp.status_code == 401
    assert resp.json()["code"] == "unauthorized"


def test_me_requires_token(client: TestClient) -> None:
    resp = client.get("/me")
    assert resp.status_code == 401
    assert resp.headers["content-type"].startswith("application/problem+json")


def test_me_rejects_garbage_token(client: TestClient) -> None:
    resp = client.get("/me", headers={"Authorization": "Bearer not-a-jwt"})
    assert resp.status_code == 401
    assert resp.json()["code"] == "invalid_token"


def test_me_aggregates_admin_role(client: TestClient, make_city, make_user, grant_role) -> None:
    city = make_city()
    admin = make_user("admin@example.com", city_id=city.id)
    grant_role(admin, "admin", city_id=city.id)

    resp = client.post("/dev/login", json={"email": "admin@example.com"})
    token = resp.json()["access_token"]
    me = client.get("/me", headers={"Authorization": f"Bearer {token}"})
    assert set(me.json()["roles"]) == {"user", "admin"}
