# NewHere — CLAUDE.md

NewHere: subscription web app to discover local events, meet people around them, and access partner offers, with multi-channel notifications (WhatsApp/email/in-app).

**The source of truth is the project brain in `project-brain/project-brain/*.md`.** This file is the index + the hard rules. When the brain and this file disagree, the brain wins — and fix this file.

> Status: as of 2026-06-10 a **working vertical slice is built** (backend `backend/`, frontend `frontend/`, infra `infra/`) — see `BUILD-RUNBOOK.md`, `NIGHT-REPORT.md` and `EXPLORATION.md`. Done so far (all stub/self-hosted, no managed cloud): J1→J5 skeleton (auth/RBAC/tenancy, events+occurrences+capacity, subscription gate + Stripe-stub + public iframe, reco + notifications + ingestion), self-hosted GoTrue + MinIO + Mailpit, MJML dev emails, partner self-service portal + invitation onboarding, check-in (QR + manual). Decisions are ADRs in `09-decisions.md` (ADR-001 → ADR-112). Backlog progress is tracked in `10-backlog.md`. Open product/business questions are in `question-to-newhere.md`.

## How to work here

- Read the relevant brain file before changing anything; it is the spec.
- **Every non-trivial decision becomes an ADR** in `09-decisions.md`, and you propagate it to the data model / specs / API / UX files it touches. Keep them in sync.
- Do not introduce a new library, provider, or architectural pattern without an ADR.
- Prefer small, well-scoped changes that match the surrounding conventions.
- **Every new feature MUST ship with an integration test** — a `@pytest.mark.story` test in `backend/tests/stories/` (`test_story_<role>_<goal>`, the user story in the docstring) that drives the feature end-to-end through the API, anchored to a criterion in `08-acceptance-tests.md`. Run with `make stories` (terse) or `make stories-spec` (prints each test's docstring as a readable user-story spec, via pytest-pspec). Keep the docstring's first line a self-contained sentence so the spec reads cleanly. Hard rule: no feature lands without its story. Browser e2e is a separate Markdown-driven Playwright "journey" layer (`frontend/e2e/`) that supplements — never replaces — the API stories; it's curated key journeys (incl. cross-user), not per-feature (ADR-042/ADR-061).

## Non-negotiable invariants

These are hard rules. Each links to its ADR for the full reasoning.

- **FastAPI is the business core and the only DB client.** The frontend never touches the database directly; all business logic and RBAC live in FastAPI. (ADR-003)
- **Frontend = React Router v7 SPA, self-hosted.** No Next.js; not on Vercel. Hosted on a VPS via Docker + Ansible. (ADR-001, ADR-002, ADR-010/011)
- **Alembic owns the `public` schema** (code-first from SQLAlchemy models). Self-hosted **GoTrue owns the `auth` schema**; object storage is **MinIO/S3** — no managed Supabase (ADR-039). Deploy runs `alembic upgrade`. (ADR-021)
- **RLS is OFF at MVP, but the schema stays RLS-ready:** every tenant/user-owned row carries its discriminator (`city_id`, owner `user_id`); enabling RLS later must be adding policies, not restructuring tables. Keep this in mind from the first migrations. (ADR-021)
- **City is the tenant.** Single deployment; every city-scoped read/write filters by `city_id`; never leak another city's data. The active city is resolved through `app/core/tenancy.get_current_city()` (config-based today, host-based later); at launch there is one active city, **hidden from the UI**, and users/partners/content auto-assign to it (create `city_id` is optional and server-defaulted). (ADR-013/057)
- **A password never skips the address check.** Sign-up with a password verifies the emailed code first, then saves the password; never call GoTrue `signUp` from a public screen (autoconfirm is on). Rule: 12 characters, 4 kinds, set on GoTrue and mirrored in `lib/password.ts`. (ADR-112)
- **Subscription gates the whole app** (ADR-016) — **suspended for the Beta** by `free_tier_enabled` (default true, ADR-090): every signed-in member is on *Gratuite*; Premium (= the paid subscription) only unlocks member prices and discount-only offers; Coaching is announced only. Paywall tests opt back in with the `paywall` fixture. Exceptions when the gate is on: auth, billing/checkout, account, health, `/public/*`.
- **Event = definition + occurrences.** Every event has ≥1 occurrence (non-recurring = 1 auto). Registration, capacity, check-in, participants, matching and tickets key off `occurrence_id`, never the event. (ADR-031)
- **Partner content is reviewed before it goes live.** A partner actor can never self-publish an event or offer: create/update clamp their status to `draft`/`pending_review` (a shared resolver in `services/content_moderation.py`); a NewHere admin approves (`→ published`) or rejects with a reason (stored in `moderation_note`, emailed to the partner). Editing a published partner item re-queues it. Admins publish directly. (ADR-072)
- **Delete only when untouched; otherwise archive.** `DELETE /events|offers/{id}` hard-deletes only with no participants/redemptions (else 409). `POST /events/{id}/archive` hides it and cancels+refunds every occurrence (reusing the occurrence-cancel machinery); a partner archiving a paid event alerts NewHere admins. `event_orders.stripe_payment_intent_id` + admin-only `GET /admin/events/{id}/orders` give the manual-refund reference list. (ADR-073)
- **Partners are suspended or archived, never « removed ».** Suspending/archiving hides the partner's content and stops its sales but cancels no ticket; hard delete only without any history (409 `partner_has_history`). Every partner action is in `admin_audit_logs` with author and before/after. Admin roles need a TOTP (aal2) session when `ADMIN_MFA_REQUIRED` is on. (ADR-111)
- **One controlled category taxonomy** (stable slugs) shared by events and user prefs; free-text `interests` are an embedding signal only. (ADR-019)
- **Multilingual fr/en/es.** `users.locale` drives UI, content display and push language; members pick it at sign-up and change it only from the profile (no per-event toggle, ADR-090). Content is LLM-translated and stored in `content_translations` (source stays in `source_locale`). Every push is localized. (ADR-022) **The UI catalogue is one dictionary keyed by message, each entry carrying `{fr, en, es}`** in `frontend/src/i18n/messages/*.ts` (`satisfies Messages` → a missing translation is a compile error). No bare user-facing string in JSX; dates/money via `useFormat()`, controlled vocabularies via `useVocabulary()`, never a hardcoded label map. (ADR-083)
- **Post-event matching** replaces friend requests: attendance-based, reciprocal-regardless-of-type, typed (friend/pro/romantic). Anonymous attendees match via a scoped match-only magic-link token. **Attendance is participant-first**: `event_participants` is the single admission table (free or paid, account or anonymous), created at registration/payment — `event_registrations`/`event_tickets` are gone, `event_orders` is the payment record only. Matching queries filter `attendance_status='attended'`. (ADR-024)
- **Payments via Stripe;** subscriptions and ticket payments are separate domains. Promo codes are NewHere-owned with a mirrored Stripe coupon (applied as a Stripe `discount`; the member discount stays local in the line item). Real Stripe (hosted Checkout: static Price for subs, dynamic `price_data` for tickets; signed webhook reusing `complete_*`) is wired behind the seam and gated by per-domain `PAYMENT_MODE`; stub is the default. **VAT via manual Stripe Tax Rates (inclusive/TTC), not Stripe Tax.** Subscriptions can be **cancelled at period end** (access until `current_period_end`, no refund; `customer.subscription.deleted` ends it). (ADR-008, ADR-025, ADR-058, ADR-059)
- **Notifications are channel-agnostic.** WhatsApp via Twilio (proactive messages MUST use an approved template), email via Brevo. Opt-in is recorded; phone is OTP-verified before WhatsApp. (ADR-007, ADR-020)
- **Qdrant is a derived, rebuildable index** — never the source of truth. (ADR-006)
- **The LLM is never the sole matching engine.** Ranking = BGE-M3 embeddings + Qdrant + BGE-reranker-base; Mistral Small only structures/translates/explains. No Redis at MVP. Client-side errors via Sentry. (ADR-028)
- **GDPR:** account deletion = immediate anonymization; payment/accounting records are retained with an anonymized link. (ADR-015)
- **Public surface = WordPress iframe, events-only,** rendered by NewHere; anonymous orders/registrations use `user_id = null`, facial price, name+email collected. Replaces billetweb. (ADR-017)
- **Frontend styling: Tailwind + shadcn/ui** (components copied into the repo via the CLI, Radix-based), with design tokens centralized as CSS variables, so the design system maps on with minimal churn. No hardcoded style literals in markup. The visual language follows **newhere.fr** (ADR-090, supersedes ADR-063 "Boulevard"): white + navy ink, **New Here blue #2A67B9** as brand and primary, grey-blue surfaces, `--premium` amber for Premium cues; **Plus Jakarta Sans** everywhere (`font-serif` = its 800 display cut), kickers **JetBrains Mono** (`font-mono`). Tokens live ONLY in `src/app.css` (`:root`/`.dark`); fonts are **self-hosted via `@fontsource`** (never the Google CDN — GDPR). (ADR-032, ADR-063)
- **Authorization is deny-by-default.** Lightweight custom RBAC/ABAC in FastAPI; every endpoint filters by `city_id` via mandatory `filter_by_city(...)` query helpers; permissions are tested at the API layer. (ADR-014)
- **Secrets:** local `.env` (gitignored) + committed `.env.example`; staging/prod in Ansible Vault, injected at deploy. Never commit real secrets. (ADR-033)
- **API versioning by header** (`X-API-Version` / `Accept` media type); URLs stay unversioned. (ADR-034)
- **API errors = RFC 9457 Problem Details** (`application/problem+json`) with a stable `code`; never leak internals. Frontend handles `problem+json` uniformly behind an error boundary + Sentry. (ADR-035)
- **Ingestion is a source-agnostic abstraction:** any source feeds a single normalized candidate contract via a per-type adapter (`scraper` now; `ics`/`api`/`manual` later); sources live in a config-driven `sources` registry; the downstream pipeline (structuring, dedup, translation, review) is generic. (ADR-036)
- **One React app** for user / partner / admin surfaces — role-gated and lazy-loaded per audience; the client split is for bundle size, security is server-side. (ADR-037)
- **App workers run as FastAPI services** (embedding, translation, notification dispatch); n8n only orchestrates scraping and schedules/triggers. (ADR-004)
- **All timestamps are UTC**; the UI displays in the city timezone (`cities.timezone`).
- **Product analytics via a generic `track(event, props)` abstraction**, vendor-neutral now, Mixpanel later — separate from operational logs and Sentry. (ADR-038)
- **Notification opt-ins live only on `notification_preferences`** (single source of truth). (ADR-020)

## Brain file map (`project-brain/project-brain/`)

- `00-vision.md` — vision, MVP scope, strategic principles
- `01-users-personas.md` — personas (incl. anonymous attendee, now MVP)
- `02-functional-specs.md` — functional specs (auth, i18n, events/occurrences, matching, payments, notifications, offers…)
- `03-non-functional.md` — security, privacy/GDPR, retention, observability, backups, performance
- `04-architecture.md` — components, ML/scraping stack, schema ownership, environments, deployment
- `05-data-model.md` — PostgreSQL tables (source of truth)
- `06-api-contracts.md` — FastAPI endpoints
- `07-ux-flows.md` — key user flows
- `08-acceptance-tests.md` — acceptance criteria
- `09-decisions.md` — **ADR log (ADR-001 → ADR-112)**
- `10-backlog.md` — milestones and backlog

## Planned stack

- **Frontend:** React Router v7 (SPA, Framework Mode), Vite, Tailwind + shadcn/ui (CSS-variable tokens). Server state via TanStack Query (`src/lib/queries/` per-domain hooks); client state via React Context/Zustand, not Redux (ADR-044).
- **Backend:** FastAPI (Python), SQLAlchemy + Alembic.
- **Data:** PostgreSQL (source of truth, self-hosted) + self-hosted GoTrue (auth) + MinIO/S3 (object storage); Qdrant (vectors). (ADR-039)
- **ML:** BGE-M3 (embeddings), BGE-reranker-base (rerank), Mistral Small (LLM); Crawl4AI + Playwright (scraping).
- **Automation:** n8n. **Payments:** Stripe. **Notifications:** Twilio (WhatsApp) + Brevo (email).
- **Infra:** Docker Compose; VPS via Ansible; environments local → staging → production. Monitoring: Sentry (client)

## Frontend conventions

Keep the SPA componentized, but by judgment — **extract when there is real duplication or a clear reuse boundary, not speculatively** (no component-per-`<div>`; premature abstraction is as bad as duplication).

- **Routes (`src/routes/*`) are thin containers**: data via TanStack Query hooks + layout/wiring only. No business logic in the client — it lives in FastAPI (ADR-003).
- **Shared feature components** live in `src/components/<domain>/` (e.g. `offers/offer-form.tsx`, `events/event-card.tsx`); design-system **primitives** in `src/components/ui/` (shadcn).
- **Forms are uncontrolled (FormData on submit) and presentational**: the form component owns its fields and calls `onSubmit(values, reset)`; the parent owns the mutation + query invalidation. Reuse one form across surfaces via props (e.g. an optional city selector) rather than copy-pasting it.
- **Server state only via TanStack Query hooks** in `src/lib/queries/` (per-domain modules + an `index.ts` barrel; ADR-044). Non-cacheable commands and RR `clientLoader` reads may use `apiFetch` directly.
- **API response types are generated**, not hand-written: `make types` regenerates `frontend/src/lib/api-types.ts` from FastAPI's OpenAPI; use `Schemas["XResponse"]` (via `src/lib/api-schemas.ts`) in the query hooks. Pydantic schemas are the source of truth; CI fails on drift. Add a `response_model` backend-side rather than typing a shape by hand. (ADR-060)
- **Typed errors** are surfaced via `errorMessage(err)` (`src/lib/errors.ts`, ADR-045); shared display vocab lives in `src/lib/constants.ts` (don't re-declare label maps per route).
- **Surface architecture (ADR-062):** each audience (`app/*`, `partner/*`, `admin/*`) is a **nested layout route + thin child routes**, wrapped by the shared **`AppShell`** (`components/shell/app-shell.tsx`: header + `AccountMenu` + per-surface nav + content container). Add a screen by adding a `NavItem` to `components/shell/nav-config.ts` — never re-inline a header. Nav is **mobile-first** (end-user = bottom tab bar / top nav on `md+`; partner & admin = sidebar on `lg+` / drawer on mobile). Wide backoffice tables use **`<ResponsiveTable>`** (`components/ui/responsive-table.tsx`: table on `md+`, stacked cards below). The **design system maps onto the `:root`/`.dark` token block in `src/app.css` only** — no DS value in JSX. Keep `data-testid="app-root"`/`"sign-out"` and the `NewHere` heading (E2E, ADR-061).

## Commands

The walking skeleton (J1→J5, mode stub) is scaffolded. See `BUILD-RUNBOOK.md` and `NIGHT-REPORT.md`.

- Env files are **per service**: `cp backend/.env.example backend/.env` (DB/GoTrue/SMTP/MinIO; loaded from `backend/.env` whatever the cwd) and `cp frontend/.env.example frontend/.env` (Vite `VITE_*`; defaults already work). No shared root `.env`.
- `make up` — Postgres only. `make up-full` — Postgres + Mailpit + GoTrue (auth) + MinIO (storage) + Qdrant. `make up-ml` — TEI BGE-M3 + reranker (ADR-052; heavy, pair with `INTEGRATIONS_MODE=real`). `make down` to stop. `make mail` — Mailpit inbox URL.
- **Notifications (ADR-040):** `NOTIFICATION_TRANSPORT` = `stub` (log, tests) | `dev_email` (every channel → email via Mailpit, http://localhost:8025) | `real` (TODO). WhatsApp/push are simulated as email in dev. All emails are MJML, compiled by `mrml` from flat templates in `backend/app/templates/email/<key>.<locale>.mjml`.
- `make migrate` — `alembic upgrade head`. `make seed` — `python -m app.db.seed`. `make storage-init` — create the MinIO bucket.
- `make types` — regenerate shared TS types from FastAPI's OpenAPI (`backend/openapi.json` → `frontend/src/lib/api-types.ts`); run after any API contract change. CI guards drift (ADR-060).
- Real auth/storage: GoTrue on :9999 (owns the `auth` schema, pre-created via `infra/initdb`), MinIO on :9000 (console :9001). Frontend calls `POST /auth/sync` after a GoTrue login to provision `public.users` (ADR-039).
- `make backend-test` / `make backend-lint` — pytest / (ruff + ruff format --check + mypy). Backend venv: `backend/.venv` (created with `uv venv` + `uv pip install -e ".[dev]"`).
- `make frontend-test` — vitest. **Frontend needs Node ≥20**: the shell default is Node 12, so `source ~/.nvm/nvm.sh && nvm use 20` first (pnpm 9). `cd frontend && pnpm dev|build|typecheck|lint`.
- `make ci` (= `scripts/ci.sh`) — full local pipeline: secret-scan + backend + frontend.
- Run backend: `cd backend && .venv/bin/uvicorn app.main:app --reload`.

Integrations are stubbed behind ports (`INTEGRATIONS_MODE=stub`); real impls are `TODO(real)` (see NIGHT-REPORT "À brancher"). API URLs are unversioned; select version via `X-API-Version` header (default 1).
