"""Logging infra (ADR-043): request correlation header + safe reconfiguration."""

from __future__ import annotations

from app.core.logging import configure_logging, get_logger


def test_request_gets_correlation_id_header(client):
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.headers.get("X-Request-ID")  # bound per request, echoed back


def test_provided_request_id_is_echoed(client):
    resp = client.get("/health", headers={"X-Request-ID": "trace-abc"})
    assert resp.headers["X-Request-ID"] == "trace-abc"


def test_configure_logging_is_idempotent():
    configure_logging()
    configure_logging()
    get_logger("app.test").info("ok", extra={"extra_fields": {"k": "v"}})
