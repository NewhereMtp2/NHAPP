"""FastAPI application factory.

Cross-cutting invariants wired here: header versioning (ADR-034), RFC 9457 Problem
Details (ADR-035), structured logging, and (in real mode) Sentry for client errors.
"""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router
from app.core.config import get_settings
from app.core.logging import RequestLogMiddleware, configure_logging, get_logger
from app.core.problem import register_problem_handlers
from app.core.versioning import APIVersionMiddleware

logger = get_logger("app.main")


def create_app() -> FastAPI:
    settings = get_settings()
    configure_logging()

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        # Ensure the object-storage bucket exists (+ public-read policy) on startup, so image
        # uploads work without a manual `make storage-init`. Idempotent; real storage only.
        if settings.storage_is_real:
            try:
                from app.providers.storage import get_storage_provider

                get_storage_provider().ensure_bucket()
                logger.info(
                    "storage_bucket_ready",
                    extra={"extra_fields": {"bucket": settings.minio_bucket}},
                )
            except Exception as exc:  # MinIO down / misconfigured — don't block the app
                logger.warning(
                    "storage_bucket_init_failed", extra={"extra_fields": {"error": str(exc)}}
                )
        yield

    app = FastAPI(
        title="NewHere API",
        version="0.1.0",
        description="NewHere business core — FastAPI (ADR-003).",
        lifespan=lifespan,
    )

    app.add_middleware(APIVersionMiddleware)
    # CORS wraps the app (handles preflight). Origins from settings (SPA dev).
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["X-API-Version", "X-Request-ID"],
    )
    # Outermost: per-request id + access log (ADR-043).
    app.add_middleware(RequestLogMiddleware)
    register_problem_handlers(app)
    app.include_router(api_router)

    logger.info(
        "app_started",
        extra={"extra_fields": {"integrations_mode": settings.integrations_mode}},
    )
    return app


app = create_app()
