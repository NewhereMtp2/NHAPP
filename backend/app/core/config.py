"""Application settings (ADR-033: secrets via env / .env, never committed)."""

from __future__ import annotations

from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict

IntegrationsMode = Literal["stub", "real"]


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

    # Real-mode placeholders (unused while integrations_mode == "stub").
    supabase_url: str = ""
    supabase_jwks_url: str = ""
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
