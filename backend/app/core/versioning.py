"""API versioning by request header (ADR-034).

URLs stay unversioned; clients select a version via `X-API-Version` (or an `Accept`
media type like `application/vnd.newhere.v1+json`). Absent header = current stable.
"""

from __future__ import annotations

import re

from fastapi import Header
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import Response

from app.core.config import get_settings

_ACCEPT_VERSION_RE = re.compile(r"application/vnd\.newhere\.v(\d+)\+json")


def resolve_version(x_api_version: str | None, accept: str | None) -> int:
    default = get_settings().api_version_default
    if x_api_version:
        try:
            return int(x_api_version)
        except ValueError:
            return default
    if accept:
        match = _ACCEPT_VERSION_RE.search(accept)
        if match:
            return int(match.group(1))
    return default


async def api_version(
    x_api_version: str | None = Header(default=None, alias="X-API-Version"),
    accept: str | None = Header(default=None),
) -> int:
    """Dependency exposing the resolved API version to endpoints."""
    return resolve_version(x_api_version, accept)


class APIVersionMiddleware(BaseHTTPMiddleware):
    """Echoes the resolved version back so clients can confirm what they got."""

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        version = resolve_version(
            request.headers.get("X-API-Version"),
            request.headers.get("Accept"),
        )
        request.state.api_version = version
        response = await call_next(request)
        response.headers["X-API-Version"] = str(version)
        return response
