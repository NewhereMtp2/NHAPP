"""Application settings (ADR-033: secrets via env / .env, never committed)."""

from __future__ import annotations

from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict

IntegrationsMode = Literal["stub", "real"]
NotificationTransport = Literal["stub", "dev_email", "real"]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Core
    integrations_mode: IntegrationsMode = "stub"
    database_url: str = "postgresql+psycopg://newhere:newhere@localhost:5432/newhere"
    jwt_secret: str = "dev-only-change-me"
    api_version_default: int = 1
    sentry_dsn: str = ""
    qdrant_url: str = "http://localhost:6333"
    environment: str = "local"

    # How far ahead recurring occurrences are generated (bounded horizon, ADR-031).
    occurrence_horizon_days: int = 56  # ~8 weeks in dev

    # Shared secret for internal (machine-to-machine) endpoints, e.g. n8n ingestion.
    internal_api_key: str = "dev-internal-key"

    # Notification transport (ADR-040). 'stub' = log only (tests); 'dev_email' = send every
    # channel as email via local SMTP (Mailpit); 'real' = Brevo/Twilio (TODO). Emails are
    # always generated via MJML templates. App URL is used in email CTAs.
    notification_transport: NotificationTransport = "stub"
    app_url: str = "http://localhost:5173"
    smtp_host: str = "localhost"
    smtp_port: int = 1025
    smtp_from: str = "NewHere <no-reply@newhere.local>"
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_starttls: bool = False

    # Identity: self-hosted GoTrue (supabase/auth) on our own Postgres (ADR-039).
    # GoTrue signs JWTs HS256 with this shared secret; FastAPI verifies them.
    gotrue_url: str = "http://localhost:9999"
    gotrue_jwt_secret: str = "dev-only-change-me"
    gotrue_jwt_aud: str = "authenticated"

    # Object storage: MinIO (S3-compatible) self-hosted (ADR-039).
    minio_endpoint: str = "http://localhost:9000"
    minio_access_key: str = "minioadmin"
    minio_secret_key: str = "minioadmin"
    minio_bucket: str = "newhere"
    minio_public_url: str = "http://localhost:9000"

    # Real-mode placeholders (unused while integrations_mode == "stub").
    stripe_secret_key: str = ""
    stripe_price_monthly: str = ""
    stripe_price_semiannual: str = ""
    brevo_api_key: str = ""

    @property
    def is_stub(self) -> bool:
        return self.integrations_mode == "stub"


@lru_cache
def get_settings() -> Settings:
    return Settings()
