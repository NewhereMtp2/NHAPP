from __future__ import annotations

from fastapi.testclient import TestClient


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
