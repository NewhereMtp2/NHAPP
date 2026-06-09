"""Health endpoint (ADR: observability). Unversioned URL, version via header (ADR-034)."""

from __future__ import annotations

from fastapi import APIRouter

router = APIRouter(tags=["health"])


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
