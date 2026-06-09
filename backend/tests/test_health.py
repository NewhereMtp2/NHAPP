from __future__ import annotations

from fastapi.testclient import TestClient


def test_health_ok(client: TestClient) -> None:
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}


def test_version_header_default(client: TestClient) -> None:
    resp = client.get("/health")
    assert resp.headers["X-API-Version"] == "1"


def test_version_header_override(client: TestClient) -> None:
    resp = client.get("/health", headers={"X-API-Version": "2"})
    assert resp.headers["X-API-Version"] == "2"


def test_problem_details_on_404(client: TestClient) -> None:
    resp = client.get("/does-not-exist")
    assert resp.status_code == 404
    assert resp.headers["content-type"].startswith("application/problem+json")
    body = resp.json()
    assert body["code"] == "not_found"
    assert body["status"] == 404
