# 03 - Non-functional Requirements

## Security

- All business APIs are protected by FastAPI authentication and authorization.
- Frontend must not directly write to business tables.
- Self-hosted GoTrue handles identity (ADR-039), but FastAPI enforces RBAC.
- Secrets are stored in environment variables or secret management, never in code. Concretely: local uses a gitignored `.env` (+ committed `.env.example`); staging/prod secrets live in Ansible Vault and are injected at deploy (ADR-033).
- Authorization is deny-by-default; every endpoint filters by `city_id` via mandatory SQLAlchemy query helpers (`filter_by_city(...)`), and permissions are tested at the API layer (ADR-014). Lightweight custom RBAC/ABAC at MVP; RLS-ready schema for a future second barrier.
- Webhooks must be signed or protected with shared secrets.
- Admin routes require explicit admin role.
- FastAPI is the sole database client (dedicated application role); the frontend never connects to PostgreSQL directly. No Row Level Security on business tables for MVP — RBAC and tenant (`city_id`) isolation are enforced in FastAPI (ADR-021). RLS is revisited only if a direct DB client is introduced.

## Privacy

- Users control social visibility.
- Users control notification channel opt-ins.
- Users can disable WhatsApp notifications.
- Users can block or report other users.
- Sensitive data should be minimized.

### GDPR rights

EU product. The following user rights must be supported:

- Right of access/portability: `GET /account/export` returns the user's personal data as JSON.
- Right to erasure: `POST /account/delete` immediately anonymizes the account (ADR-015/053) — the `users` row is kept as a scrubbed tombstone that stays the anonymized link for retained accounting records. Hard deletion is not used because payment records carry a legal retention obligation.
- Consent history is recorded append-only in `consent_records`, with policy version and source.
- A legal basis and a privacy policy version are tracked for consent.

### Data retention

- Payment and accounting records: retained for the legal period (about 10 years in France), kept with an anonymized link after account deletion.
- Anonymized account: PII scrubbed immediately on deletion; the row is retained anonymized.
- Webhook logs: about 90 days.
- Notification logs: about 12 months.
- Job and scraping logs: about 90 days.
- Audit logs (admin actions): retained for the platform's accountability needs.

## Reliability

- PostgreSQL is the source of truth.
- Qdrant can always be rebuilt from PostgreSQL records.
- n8n workflows must be idempotent where possible.
- External webhooks must be logged.
- Jobs must track status and errors.

## Backups

A daily backup is required for all critical data.

### Daily backup scope

- PostgreSQL database
- MinIO/S3 object storage bucket backup/export (ADR-039)
- Qdrant snapshots
- n8n workflow data and credentials/configuration
- Docker Compose files
- environment templates, excluding raw secrets in git
- Ansible inventory and playbooks

### Restore requirement

Backups are not considered valid until restore has been tested.

Recommended restore drill:

- Monthly restore test to staging
- Verify database integrity
- Verify Qdrant collections or rebuild them
- Verify n8n workflows can start

## Error handling

See ADR-035.

- The API returns errors as RFC 9457 Problem Details (`application/problem+json`) with a stable machine-readable `code`; internals and stack traces are never leaked.
- FastAPI exception handlers map domain and validation errors to this shape centrally.
- The frontend handles `problem+json` uniformly (field/inline errors + toast) behind a global error boundary and reports unexpected errors to Sentry.
- Webhooks keep the response shape their provider expects (not Problem Details).

## Observability

The system must log:

- API requests
- API errors
- Background jobs
- Scraping jobs
- Embedding jobs
- Notification attempts
- Payment webhooks
- WhatsApp callbacks
- Stripe events

Minimum tools:

- Structured application logs
- Docker logs
- Uptime monitoring
- Sentry for client-side (frontend) error tracking (ADR-028); server-side dashboards (Grafana) deferred

### Product analytics

- Success metrics (00-vision) are instrumented through a generic, vendor-neutral product-event logging abstraction (`track(event, props)`), wired to Mixpanel later (ADR-038).
- This is separate from operational logs and from Sentry; the event schema (names/properties) is defined up front so data can be backfilled.

## Performance

MVP target:

- FastAPI p95 response below 500ms for normal API operations
- Recommendation endpoint can be asynchronous if needed
- Event pages load quickly as SPA
- Background jobs should not block user-facing APIs

## Scalability

MVP uses Docker Compose on VPS.

Scale later by separating:

- FastAPI
- PostgreSQL
- Qdrant
- n8n
- workers

## Deployment safety

Promotion path:

```text
Local -> Staging VPS -> Production VPS
```

No direct local-to-production deployment.

## Compliance and operational concerns

- Keep Stripe event logs.
- Keep notification consent history.
- Keep WhatsApp opt-in status.
- Keep audit logs for admin actions.
- Notification providers (Twilio for WhatsApp, Brevo for email, ADR-020) require a signed DPA and an EU data-handling review before production. Note: WhatsApp message content always transits Meta regardless of provider; EU residency mainly concerns email and provider-stored metadata.

## Testing strategy (ADR-042)

- **User stories = API integration tests.** pytest + FastAPI `TestClient` against a real Postgres test DB (SAVEPOINT rollback), in-memory Qdrant, stub providers. One story = one `@pytest.mark.story` test in `backend/tests/stories/` (`test_story_<role>_<goal>`, story in the docstring), anchored to a criterion in `08-acceptance-tests.md`. A whole story runs end-to-end through the API (e.g. signup → pay → register → check-in); the auth seam is `POST /auth/sync` with a stub token.
- **Every feature ships with a story.** `make stories` (= `pytest -m story`) runs the catalog; stories also run in the full suite (`make backend-test`).
- **Browser e2e (Playwright) deferred** — at most one happy-path smoke when the UI stabilizes, never per feature. GoTrue's own signup/login is covered by provider unit tests.
