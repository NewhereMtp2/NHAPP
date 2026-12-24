"""Application settings (ADR-033: secrets via env / .env, never committed)."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict

IntegrationsMode = Literal["stub", "real"]
NotificationTransport = Literal["stub", "dev_email", "real"]

# backend/.env (config.py is backend/app/core/config.py -> parents[2] = backend/), resolved
# absolutely so it loads whatever the cwd is. The frontend has its own frontend/.env (VITE_*).
_BACKEND_ENV = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(_BACKEND_ENV),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Core
    integrations_mode: IntegrationsMode = "stub"
    # Per-domain overrides (empty = inherit integrations_mode). Lets local dev run real GoTrue
    # auth / MinIO storage while payments/embeddings/llm stay stub (ADR-039).
    auth_mode: str = ""  # "" | "stub" | "real"
    storage_mode: str = ""  # "" | "stub" | "real"
    ml_mode: str = ""  # "" | "stub" | "real" — embeddings/rerank/LLM only (ADR-052)
    llm_mode: str = ""  # "" | "stub" | "real" — Mistral LLM ONLY (extract/categorize/translate),
    # independent of embeddings/rerank so dev can use real Mistral with stub embeddings (no TEI).
    payment_mode: str = ""  # "" | "stub" | "real" — Stripe checkout/webhook/coupons (ADR-008)
    # Beta free tier (ADR-090): every signed-in member gets the app; only the member discount
    # stays Premium-only (an active paid subscription). False restores the ADR-016 paywall.
    free_tier_enabled: bool = True
    geocoding_mode: str = ""  # "" | "stub" | "real" — address autocomplete via Photon/OSM (ADR-065)
    # Browser origins allowed to call the API (SPA dev server). Comma-separated.
    cors_origins: str = "http://localhost:5273,http://localhost:5173"
    database_url: str = "postgresql+psycopg://newhere:newhere@localhost:5432/newhere"
    jwt_secret: str = "dev-only-change-me"
    api_version_default: int = 1
    sentry_dsn: str = ""
    qdrant_url: str = "http://localhost:6333"
    environment: str = "local"

    # Ingestion (ADR-036): cap the number of paginated requests per source run. Unset (None) =
    # no cap (staging/prod pull everything); set to a small number in dev so test loops don't fetch
    # a source's whole history. A source's own config `max_pages` overrides this.
    ingestion_max_pages: int | None = None

    # Logging (ADR-043). level: DEBUG/INFO/WARNING/... ; format: 'console' (dev, human/colored)
    # or 'json' (prod, one line/event → exportable to Loki/ELK/Datadog by scraping stdout).
    # log_sql echoes SQLAlchemy statements (very verbose; off by default).
    log_level: str = "INFO"
    log_format: Literal["console", "json"] = "console"
    log_sql: bool = False

    # How far ahead recurring occurrences are generated (bounded horizon, ADR-031).
    occurrence_horizon_days: int = 56  # ~8 weeks in dev

    # Scraped-event dedup (ADR-029): a candidate whose embedding cosine-similarity to an existing
    # published event (same city) is ≥ this is flagged `duplicate_suggested` for admin review.
    dedup_similarity_threshold: float = 0.92

    # Post-event match prompt (ADR-050): the auto sweep prompts occurrences ended at least this many
    # hours ago (≈ "the day after"). The sweep is pinged by a deploy-time cron/systemd timer.
    match_prompt_delay_hours: int = 12
    match_prompt_window_days: int = 7  # only sweep recently-ended occurrences (bounds the scan)

    # Weekly recommendation digest (ADR-051): skip a user who already got an event_recommendation
    # within this many days (anti-spam). The digest is pinged by a deploy-time weekly cron.
    recommendation_min_interval_days: int = 6

    # Shared secret for internal (machine-to-machine) endpoints, e.g. n8n ingestion.
    internal_api_key: str = "dev-internal-key"

    # Single-active-city tenancy (ADR-013/057). The slug of THE city this deployment serves;
    # resolved by app/core/tenancy.get_current_city(). Empty → fall back to the only is_active
    # city (dev/test convenience). LATER: per-domain tenancy resolves the city from the host.
    active_city_slug: str = ""

    # Notification transport (ADR-040). 'stub' = log only (tests); 'dev_email' = send every
    # channel as email via local SMTP (Mailpit); 'real' = Brevo/Twilio (TODO). Emails are
    # always generated via MJML templates. App URL is used in email CTAs.
    notification_transport: NotificationTransport = "stub"
    app_url: str = "http://localhost:5273"  # SPA dev port (keep in sync with vite.config)
    # Public base URL of this API, for links inside emails (the ticket QR image, ADR-101).
    api_public_url: str = "http://localhost:8000"
    # New Here's commission on in-app partner sales (ADR-102), excl. VAT, and the VAT applied to
    # it. Configuration, never a literal in the UI (spec §5).
    commission_rate_pct: float = 10.0  # ADR-104: partner bears Stripe fees
    commission_rate_newhere_fees_pct: float = 15.0  # ADR-104: NewHere bears Stripe fees
    payout_delay_days: int = 7  # ADR-104: partner payout after the event
    commission_vat_pct: float = 20.0
    # Partner sales are destination charges (ADR-106): Stripe debits its fees from New Here. When
    # the partner bears them (ADR-104), New Here holds this cap at payment time — Stripe's dearest
    # card rate in France (non-EEA cards) — then gives the partner back the difference with the
    # actual fee as soon as Stripe reports it (ADR-110): the partner pays the real Stripe fee.
    stripe_fee_cap_pct: float = 3.25
    stripe_fee_cap_fixed_cents: int = 25
    # Where New Here's own organiser emails go (first-party events, ADR-101).
    newhere_contact_email: str = "contact@newhere.fr"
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
    # Two-factor for platform admins (ADR-111): an admin / super_admin whose session is not
    # `aal2` (GoTrue TOTP verified) is treated as a plain member until they verify a code.
    admin_mfa_required: bool = False

    # Object storage: MinIO (S3-compatible) self-hosted (ADR-039).
    minio_endpoint: str = "http://localhost:9000"
    minio_access_key: str = "minioadmin"
    minio_secret_key: str = "minioadmin"
    minio_bucket: str = "newhere"
    minio_public_url: str = "http://localhost:9000"
    minio_region: str = "us-east-1"  # MinIO's default; set per-region when moving to S3/R2

    # NewHere first-party brand (ADR-048): the publisher identity shown for NULL-owned content
    # (events/offers with no partner). Config-driven for MVP; a `brands` table can replace it later.
    newhere_brand_name: str = "NewHere"
    newhere_brand_logo_url: str = ""  # e.g. a MinIO asset URL; empty = no logo
    newhere_brand_website_url: str = ""

    # Legal notice printed at the foot of every outgoing email (ADR-079). Config, not hardcoded:
    # the company details change (capital, registrations) without touching 13 templates.
    legal_entity: str = "NEW HERE SAS"
    legal_address: str = "250 rue Maryam Mirzakhani – Bâtiment TERRA, 34000 Montpellier"
    legal_siren: str = "101 943 645"
    legal_rcs: str = "Montpellier"
    legal_capital: str = "3 000 €"
    legal_vat: str = "FR35101943645"
    legal_website: str = "https://newhere.fr"
    # Free-text tail for regulated mentions (ORIAS registration, ACPR supervision, professional
    # indemnity policy). One string per locale so legal can reword any of them without a code
    # change; en/es fall back to fr when left empty (ADR-079).
    legal_extra: str = (
        "Enregistrée à l'ORIAS (www.orias.fr) sous le numéro 26005612 en qualité de courtier "
        "en assurance. Sous le contrôle de l'ACPR, 4 place de Budapest, 75009 Paris cedex 9 "
        "(www.acpr.banque-france.fr). Assurance Responsabilité Civile Professionnelle "
        "(conforme aux articles L.511-1 à L.515-1 et R.511-1 à R.541-1 du Code des assurances) "
        "— Police n° #RK0003741 - MARKEL INSURANCE SE"
    )
    legal_extra_en: str = (
        "Registered with ORIAS (www.orias.fr) under number 26005612 as an insurance broker, "
        "supervised by the ACPR, 4 place de Budapest, 75009 Paris cedex 9 "
        "(www.acpr.banque-france.fr). Professional indemnity insurance (in accordance with "
        "articles L.511-1 to L.515-1 and R.511-1 to R.541-1 of the French Insurance Code) "
        "— Policy no. #RK0003741 - MARKEL INSURANCE SE"
    )
    legal_extra_es: str = (
        "Inscrita en ORIAS (www.orias.fr) con el número 26005612 en calidad de corredora de "
        "seguros, bajo la supervisión de la ACPR, 4 place de Budapest, 75009 París cedex 9 "
        "(www.acpr.banque-france.fr). Seguro de Responsabilidad Civil Profesional (conforme a "
        "los artículos L.511-1 a L.515-1 y R.511-1 a R.541-1 del Código de Seguros francés) "
        "— Póliza n.º #RK0003741 - MARKEL INSURANCE SE"
    )

    # ML serving (ADR-052). In real mode embeddings/rerank are served by HuggingFace TEI
    # containers (CPU); the LLM (Mistral Small) structures/translates/explains — never ranks
    # alone (ADR-028). URLs/keys here; the providers call them over HTTP.
    embeddings_url: str = "http://localhost:8085"  # TEI serving BAAI/bge-m3 (dim 1024)
    reranker_url: str = "http://localhost:8086"  # TEI serving BAAI/bge-reranker-base
    mistral_api_key: str = ""
    mistral_base_url: str = "https://api.mistral.ai/v1"
    mistral_model: str = "mistral-small-latest"

    # Geocoding/address autocomplete (ADR-065): Photon (OpenStreetMap), no API key. The public
    # komoot instance by default; self-host later by changing this URL. Proxied server-side (the
    # browser never calls the third party). Send a descriptive User-Agent (OSM usage policy).
    geocoding_url: str = "https://photon.komoot.io"
    geocoding_user_agent: str = "NewHere/1.0 (+https://newhere.app)"

    # Real-mode placeholders (unused while integrations_mode == "stub").
    stripe_secret_key: str = ""
    stripe_price_monthly: str = ""  # static Stripe Price id (monthly plan)
    stripe_price_semiannual: str = ""  # static Stripe Price id (6-month plan)
    stripe_webhook_secret: str = ""  # signs /webhooks/stripe payloads
    # Connect (ADR-105): events from connected accounts come on their own endpoint and secret.
    stripe_connect_webhook_secret: str = ""  # signs /webhooks/stripe/connect payloads
    # On (lot D2): a paid partner event can't be published until the partner can take payments.
    stripe_connect_required: bool = False
    # Manual VAT TaxRate id (inclusive/TTC, ADR-058) attached to checkout line items. A reduced
    # rate (e.g. cultural events 5.5%) can be added later as a per-product selection.
    stripe_tax_rate_id: str = ""
    brevo_api_key: str = ""

    @property
    def is_stub(self) -> bool:
        return self.integrations_mode == "stub"

    @property
    def auth_is_real(self) -> bool:
        return (self.auth_mode or self.integrations_mode) == "real"

    @property
    def storage_is_real(self) -> bool:
        return (self.storage_mode or self.integrations_mode) == "real"

    @property
    def ml_is_real(self) -> bool:
        # ML only — lets dev run real BGE/Mistral while payments/notifs stay stub.
        return (self.ml_mode or self.integrations_mode) == "real"

    @property
    def llm_is_real(self) -> bool:
        # LLM only (Mistral): real when LLM_MODE=real, or inherited from ML_MODE/INTEGRATIONS_MODE.
        # Lets dev run real Mistral (extract/categorize) with stub embeddings — no TEI containers.
        return (self.llm_mode or self.ml_mode or self.integrations_mode) == "real"

    @property
    def payment_is_real(self) -> bool:
        # Payments only — real Stripe checkout/webhook/coupons (ADR-008/058).
        return (self.payment_mode or self.integrations_mode) == "real"

    @property
    def geocoding_is_real(self) -> bool:
        # Geocoding only — real Photon/OSM autocomplete; stub stays offline/deterministic (ADR-065).
        return (self.geocoding_mode or self.integrations_mode) == "real"

    @property
    def cors_origins_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
