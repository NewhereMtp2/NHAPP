# 04 - Architecture

## High-level architecture

```text
Frontend SPA
  -> FastAPI business API
    -> PostgreSQL
    -> GoTrue (identity)
    -> MinIO/S3 (object storage)
    -> Qdrant
    -> Stripe
    -> notification abstraction
  -> n8n automation callbacks/jobs
```

## Core components

### Frontend

- React Router v7 Framework Mode
- Vite
- MVP is 100% SPA
- One app for user / partner / admin surfaces, role-gated and lazy-loaded per audience (ADR-037)
- SSR is explicitly deferred
- All timestamps are handled in UTC; the UI displays in the relevant city timezone (`cities.timezone`)
- Styling: Tailwind + shadcn/ui (components copied into the repo via its CLI, built on Radix), with design tokens (colors, spacing, typography, radii) centralized as CSS variables, so the visual layer can be reskinned with minimal churn. No ad-hoc hardcoded style values scattered in markup. The visual language is the "Boulevard" direction (ADR-063): cream paper + warm ink, rose brand + navy accent; Instrument Serif (display) / DM Sans (body) / JetBrains Mono (kickers), self-hosted via @fontsource (no Google CDN, GDPR). See ADR-032 + ADR-063.

### Backend

- FastAPI is the business core.
- All business rules live in FastAPI.
- FastAPI owns RBAC, permissions, validation and public API contracts.

### Database

- Self-hosted PostgreSQL for MVP (no managed Supabase, ADR-039).
- PostgreSQL is the source of truth.
- Self-hosted GoTrue (`supabase/auth`) handles identity.
- MinIO (S3-compatible) handles object storage.

### Schema ownership and migrations

- Alembic owns the `public` business schema, code-first from the FastAPI SQLAlchemy models (ADR-021). Migrations are versioned in the backend repo and applied in CI/deploy.
- GoTrue owns the `auth` schema (pre-created on init); NewHere never migrates it. `users.auth_user_id` references the GoTrue user id, and FastAPI creates the `public.users` row via `POST /auth/sync` after sign-up (ADR-039).
- FastAPI connects directly to PostgreSQL via SQLAlchemy with a dedicated application role, not via PostgREST/data APIs.
- No Row Level Security on business tables for MVP: FastAPI is the sole DB client and enforces RBAC and tenant (`city_id`) isolation in code. RLS is revisited only if a direct DB client is ever introduced.

### Object storage

- MinIO (S3-compatible) for avatars, event images, partner assets and offer images (ADR-039).
- Storage is accessed through signed upload/download flows (presigned PUT/GET); the DB stores only object URLs.
- S3-compatible by design, so it migrates to S3/R2 with no code change.

### Vector database

- Qdrant stores derived embeddings.
- Qdrant can be rebuilt from PostgreSQL data.

### ML and scraping stack

See ADR-028.

- Embeddings: BGE-M3 (FastAPI service, CPU).
- Reranking: BGE-reranker-base (FastAPI service, CPU).
- LLM: Mistral Small, used for scraped-event structuring, content translation (ADR-022) and recommendation explanations — never as the primary matching engine.
- Scraping: Playwright (JS pages) + Crawl4AI (HTML → markdown), used by `scraper`-type adapters. Ingestion is a source-agnostic abstraction: adapters emit a normalized candidate contract, sources are declared in a DB `sources` registry, and the downstream pipeline (LLM structuring, dedup, translation) stays generic. Adding a site = a row + an adapter (ADR-036).
- No Redis at MVP; n8n runs without queue mode until volume requires it.
- Monitoring: Sentry, client-side (frontend error tracking). Server-side metrics/dashboards (Grafana) remain deferred.

### Automation

- n8n handles scraping orchestration, scheduled/cron triggers and operational automations — not business logic.
- The application workers — embedding, translation, notification dispatch — run as **FastAPI services** (background workers), not in n8n. n8n may trigger them on a schedule, but the logic lives in FastAPI.
- A translation worker (LLM, e.g. Mistral Small) pre-generates content translations into fr/en/es on publish/approval and writes them to `content_translations` (ADR-022), mirroring the embedding job pattern.

### Payments

- Stripe handles subscriptions and event ticket payments.
- Stripe webhooks hit FastAPI.
- FastAPI persists payment state.

### Notifications

- Notification abstraction supports WhatsApp, email, push and in-app.
- Channel selection is data-driven.
- Providers: WhatsApp via Twilio, email via Brevo (ADR-020). Providers sit behind the abstraction and are swappable.
- Proactive WhatsApp messages require pre-approved templates; NewHere keeps a template catalog (`message_templates`).

### Product analytics

- A vendor-neutral `track(event, props)` abstraction (frontend + backend) instruments success metrics; a Mixpanel adapter is wired later (ADR-038). Separate from operational logs and Sentry.

## Environments

### Local development

Runs on developer machine with Docker Compose.

```text
frontend
fastapi
postgres (self-hosted)
gotrue
minio
qdrant
n8n
```

Local URLs:

```text
frontend: http://localhost:3000
fastapi:  http://localhost:8000
qdrant:   http://localhost:6333
n8n:      http://localhost:5678
```

Local webhooks can use Cloudflare Tunnel or ngrok.

### Staging VPS

Dedicated VPS for QA and pre-production validation.

Purpose:

- Test deployments
- Test migrations
- Test scraping jobs
- Test Stripe test mode
- Test WhatsApp sandbox/test flows if available
- Restore backup drills

### Production VPS

Dedicated VPS for real users, partners, payments and notifications.

Purpose:

- Production traffic
- Real payment flows
- Real notification dispatch
- Daily backups

## Deployment

Deployment is managed with Ansible.

### Infra repository structure

```text
infra/
  inventory/
    staging
    production
  playbooks/
    bootstrap.yml
    deploy.yml
    backup.yml
    restore.yml
  roles/
    docker/
    traefik/
    app/
    backups/
    monitoring/
```

### Deployment commands

```bash
ansible-playbook -i infra/inventory/staging infra/playbooks/deploy.yml
ansible-playbook -i infra/inventory/production infra/playbooks/deploy.yml
```

## Docker Compose services

Expected services:

```text
frontend
fastapi
qdrant
n8n
traefik or caddy
uptime-kuma optional
```

All data services are self-hosted (PostgreSQL, GoTrue, MinIO, Qdrant) — see infra/docker-compose.yml (ADR-039). No managed cloud data dependency for the MVP.

## Network boundaries

- Public: frontend, FastAPI, selected n8n webhooks
- Private: Qdrant, internal n8n UI if possible, database if self-hosted
- Admin access should be restricted

## Recommended request flow

### User app flow

```text
Browser SPA -> FastAPI -> PostgreSQL -> response
```

### Recommendation flow

```text
FastAPI -> PostgreSQL user/event data -> Qdrant search -> reranker -> response
```

### Scraping flow

```text
n8n -> scraper -> LLM structuring -> FastAPI ingestion endpoint -> PostgreSQL pending review
```

### Notification flow

```text
FastAPI creates notification -> n8n/worker sends channel message -> delivery status stored
```
