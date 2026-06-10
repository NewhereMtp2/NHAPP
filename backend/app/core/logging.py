"""Structured logging via structlog (ADR-043).

Operational logs only (separate from product analytics and Sentry). One config drives two
renderings from the same pipeline:
- dev  → `console`: human-readable, colored, verbose (great for tracking what happens).
- prod → `json`: one JSON object per event on stdout, exportable to Loki/ELK/Datadog by
  scraping container logs — no app change needed to ship logs.

`get_logger()` returns a stdlib logger, so existing call sites keep working unchanged
(`logger.info("event", extra={"extra_fields": {...}})`). Logs from uvicorn and SQLAlchemy are
routed through the same formatter for consistency. A per-request `request_id` is bound via
contextvars so every line within a request is correlated (and returned as `X-Request-ID`).
"""

from __future__ import annotations

import logging
import sys
import time
import uuid
from collections.abc import Awaitable, Callable

import structlog
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response
from structlog.typing import EventDict, WrappedLogger

from app.core.config import get_settings


def _lift_extra_fields(_logger: WrappedLogger, _method: str, event_dict: EventDict) -> EventDict:
    """Merge the stdlib `extra={"extra_fields": {...}}` payload into the event dict."""
    record = event_dict.get("_record")
    if record is not None:
        for key, value in getattr(record, "extra_fields", {}).items():
            event_dict[key] = value
    return event_dict


def configure_logging() -> None:
    settings = get_settings()
    level = getattr(logging, settings.log_level.upper(), logging.INFO)

    shared: list[structlog.typing.Processor] = [
        structlog.contextvars.merge_contextvars,
        structlog.stdlib.add_logger_name,
        structlog.stdlib.add_log_level,
        structlog.processors.TimeStamper(fmt="iso", utc=True),
        structlog.processors.StackInfoRenderer(),
    ]
    renderer: structlog.typing.Processor = (
        structlog.processors.JSONRenderer()
        if settings.log_format == "json"
        else structlog.dev.ConsoleRenderer()
    )

    formatter = structlog.stdlib.ProcessorFormatter(
        foreign_pre_chain=[*shared, _lift_extra_fields, structlog.processors.format_exc_info],
        processors=[
            _lift_extra_fields,
            structlog.stdlib.ProcessorFormatter.remove_processors_meta,
            renderer,
        ],
    )

    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(formatter)
    root = logging.getLogger()
    root.handlers = [handler]
    root.setLevel(level)

    # Route library loggers through our formatter (drop their own handlers).
    for name in ("uvicorn", "uvicorn.error", "uvicorn.access"):
        lib = logging.getLogger(name)
        lib.handlers = []
        lib.propagate = True
        lib.setLevel(level)
    logging.getLogger("sqlalchemy.engine").setLevel(
        logging.INFO if settings.log_sql else logging.WARNING
    )
    # Quiet third-party noise even at LOG_LEVEL=DEBUG (HTTP client internals, asyncio, AWS SDK):
    # we keep our own `app.*` loggers verbose, but these libraries are not actionable.
    for noisy in ("httpcore", "httpx", "asyncio", "urllib3", "botocore", "boto3", "s3transfer"):
        logging.getLogger(noisy).setLevel(logging.WARNING)

    structlog.configure(
        processors=[*shared, structlog.stdlib.ProcessorFormatter.wrap_for_formatter],
        logger_factory=structlog.stdlib.LoggerFactory(),
        wrapper_class=structlog.stdlib.BoundLogger,
        cache_logger_on_first_use=True,
    )


def get_logger(name: str) -> logging.Logger:
    return logging.getLogger(name)


_access_logger = structlog.stdlib.get_logger("app.request")


class RequestLogMiddleware(BaseHTTPMiddleware):
    """Bind a request_id for the whole request (so all logs correlate), log one access line
    with method/path/status/duration, and echo the id as `X-Request-ID`."""

    async def dispatch(
        self, request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        request_id = request.headers.get("X-Request-ID") or uuid.uuid4().hex[:12]
        structlog.contextvars.bind_contextvars(request_id=request_id)
        start = time.perf_counter()
        try:
            response = await call_next(request)
        finally:
            duration_ms = round((time.perf_counter() - start) * 1000, 1)
        _access_logger.info(
            "request",
            method=request.method,
            path=request.url.path,
            status=response.status_code,
            duration_ms=duration_ms,
        )
        response.headers["X-Request-ID"] = request_id
        structlog.contextvars.clear_contextvars()
        return response
