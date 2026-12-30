# 09 - Decisions

## ADR-001: Frontend is React Router v7 SPA for MVP

Decision: Use React Router v7 Framework Mode, but run the MVP as a SPA.

Rationale:

- Faster delivery
- Less SSR complexity
- Product validation matters more than SEO initially
- SSR can be added later for public pages if needed

## ADR-002: Remove Next.js

Decision: Do not use Next.js.

Rationale:

- The project owner prefers React Router v7.
- SSR is not required for MVP.

## ADR-003: FastAPI is the business core

Decision: Add FastAPI as central backend.

Rationale:

- Clear API contracts
- Centralized RBAC
- Business logic is testable
- Frontend does not directly manipulate database tables
- n8n does not become the business logic layer

## ADR-004: n8n is automation only

Decision: Use n8n for scraping orchestration, cron/scheduled triggers and operational automation. The application workers (embedding, translation, notification dispatch) run as FastAPI services; n8n may trigger them on a schedule but does not hold their logic (ADR-037 lineage).

Rationale:

- n8n is good for orchestration and scheduling
- Business rules and workers should remain in code (FastAPI), testable
- Easier to test and maintain FastAPI logic

## ADR-005: PostgreSQL is source of truth

> Amended by ADR-039: data store is plain self-hosted PostgreSQL; Auth = self-hosted GoTrue, Storage = MinIO/S3 (no managed Supabase).

Decision: Use PostgreSQL as primary data store.

Rationale:

- Strong relational model
- Good for users, events, payments, partners, permissions and logs
- Supabase provides Auth, Storage and dashboard

## ADR-006: Qdrant is a derived index

Decision: Qdrant is never source of truth.

Rationale:

- Vectors can be rebuilt
- Business state belongs in PostgreSQL
- Safer backup and recovery model

## ADR-007: Notification abstraction

Decision: Notifications must be channel-agnostic.

Supported channels:

- WhatsApp
- Email
- Push, later
- In-app

Rationale:

- Avoid dependency on WhatsApp
- Allow fallback channels
- Support future product changes

## ADR-008: Separate subscriptions from event ticket payments

Decision: Model user subscriptions and event ticket payments separately.

Rationale:

- Different lifecycle
- Different Stripe objects
- Easier accounting and debugging

## ADR-009: Scraped events require human review

Decision: MVP never auto-publishes scraped events.

Rationale:

- Quality control
- Duplicate risk
- Legal/content risk
- Better user trust

## ADR-010: Local -> Staging VPS -> Production VPS

Decision: Use three environments.

Rationale:

- Local for development
- Staging for QA and restore tests
- Production for real users and payments

## ADR-011: Use Ansible for deployments

Decision: Provision and deploy VPS environments with Ansible.

Rationale:

- Repeatable deployments
- Clear environment parity
- Easier disaster recovery
- Infrastructure as code

## ADR-012: Daily backups for all critical data

Decision: Perform daily backups.

Scope:

- PostgreSQL
- Supabase Storage or object storage
- Qdrant snapshots
- n8n workflows/config
- deployment configuration

Rationale:

- Product will handle payments, users and partner data
- Recovery must be possible outside the VPS provider

## ADR-013: City is the tenant, modeled logically in a single deployment

Decision: Treat each launched city as a tenant, enforced logically through a `city_id` discriminator inside a single application and database, not through one deployment per city.

Scope:

- A `cities` table holds only launched cities, not a national gazetteer.
- Core business rows (users, events, partners, offers) carry a `city_id`.
- Queries and recommendations are scoped to a city.
- City centre latitude/longitude and timezone live on the `cities` row.

Rationale:

- Operational simplicity: one deployment, one backup, one migration path.
- Launching a city is an INSERT plus config, not a new environment.
- Cross-city features (a user moving cities) remain possible later.
- Avoids the ops multiplication of one deployment per city.

Consequences:

- Tenant isolation is enforced in FastAPI, not by physical separation.
- Every list/read of city-scoped data must filter by `city_id`.
- No PostGIS for MVP: raw latitude/longitude plus in-app distance is enough for a single dense city. PostGIS and radius search are deferred.
- User geolocation (per-user latitude/longitude) is deferred; `city_id` is sufficient for MVP and lighter on privacy.

## ADR-014: Two kinds of roles, permissions mapped in code

Decision: Split roles into platform roles and organization roles, and map roles to capabilities in FastAPI code rather than in a database permissions table.

Model:

- Platform roles live in `user_roles`: `admin`, `super_admin`, with a nullable `city_id` (null = all cities, set = scoped to one city, e.g. a city moderator).
- Organization roles live in `organization_members.role`: `partner_admin`, `partner_member`.
- `user` is the implicit default for any authenticated account and has no row.
- `/me` returns the aggregated role list (base `user` plus platform and organization roles).

Rationale:

- A nullable `city_id` lets a platform admin be delegated a single city, consistent with the city-as-tenant model (ADR-013), without forcing it.
- Role-to-capability mapping in code keeps business rules testable and avoids a premature permissions table (ADR-003, ADR-004).
- `super_admin` is always global (`city_id` null).

MVP enforcement strategy:

- A lightweight custom RBAC/ABAC in FastAPI (no Casbin/Oso yet; reassess them if relational/policy complexity grows).
- **Deny by default**: access is denied unless a rule explicitly grants it.
- Every endpoint filters explicitly by `city_id`; tenant scoping goes through mandatory SQLAlchemy query helpers (e.g. `filter_by_city(query, current_user.city_id)`) so it can't be forgotten.
- Permissions are tested at the API layer.
- This is the single barrier at MVP; RLS stays off but the schema is kept RLS-ready (ADR-021), so RLS can later be enabled as a strict second barrier while FastAPI keeps the complex business rules (active subscription, organizer role, matching, offers, Stripe conditions).

Consequences:

- A DB permissions table (or Casbin/Oso) can be added later if fine-grained, data-driven or relational permissions become necessary.
- City-scoped admins must have their back-office queries filtered by their granted `city_id`.

## ADR-015: Account deletion is immediate anonymization, not hard delete

Decision: Satisfy the GDPR right to erasure by immediately anonymizing the account on request, not by hard-deleting rows.

Rationale:

- Payment and accounting records carry a legal retention obligation (about 10 years in France); hard delete would violate it.
- GDPR erasure is satisfied by anonymization when records must legally be kept.
- Immediate (no grace period) keeps the MVP simple and avoids a scheduled scrub job.

Scope of anonymization:

- Scrub PII on `users`: email, phone, display_name, avatar; set `status = 'anonymized'` and `deleted_at`.
- Remove the profile vector from Qdrant, cancel pending notifications, drop social edges (match intents/matches, blocks).
- Retain `event_orders`, `event_tickets`, `subscription_events`, `payment_events` with an anonymized link.
- Record an `account_deletion_requests` row and an `admin_audit_logs` entry.

Consequences:

- Deletion is irreversible immediately; no recovery window.
- Consent history lives in `consent_records` (append-only); current opt-in state stays on `notification_preferences`.
- A grace period can be introduced later if account-takeover abuse becomes a concern.

## ADR-016: User subscription gates the whole app

Decision: A user subscription is the entry condition to the app. There is no free tier inside the app, no per-feature gating, and no free trial for MVP. Payment is immediate at sign-up.

Updated 2026-06-09: two plans are offered — monthly and 6-month (the 6-month is discounted ~20%). Everything else (hard paywall, no per-feature gating, no trial, pay at sign-up) is unchanged.

Model:

- Two plans: monthly and 6-month (~20% cheaper). `subscriptions.plan` holds which one.
- FastAPI enforces an access gate on every app endpoint; without an active subscription the app returns 402/403.
- Exceptions to the gate: auth, billing/checkout, account, health, and `/public/*`.
- Event pricing is independent of the subscription: each event has a free checkbox, a facial price, and an optional subscriber discount in percent. Subscribers get the discounted price; anonymous buyers always pay the facial price.
- Partners are free for MVP and onboard via an activation link; a partner subscription is expected later.

Rationale:

- The product owner wants paid access from the start, not freemium.
- Keeps the access model and Stripe integration simple (one plan, no trial logic).
- Member discount on tickets gives subscribers tangible recurring value.

Consequences:

- Acquisition friction is high without a trial; revisit a trial if conversion is weak.
- The MVP goal of validating recommendations/notifications is now validated on a paying cohort, not a free one.
- The access gate must be centralized and tested (one bypass = whole app exposed).

## ADR-017: Public embeddable event checkout for anonymous visitors

Decision: Ship in MVP a public, unauthenticated, embeddable surface (iframe) on the corporate site where anonymous visitors can view an event and register (free) or pay (paid) without an account.

Updated 2026-06-09: the corporate site is WordPress, and the integration is iframe widgets rendered by NewHere (no native WP/API rendering — accepts weaker SEO for MVP). The public surface stays events-only; public browsing of Offers & Services and affiliate-link redirects are deferred. This iframe checkout replaces billetweb.

Model:

- `/public/*` endpoints, unauthenticated, expose only event data.
- Anonymous orders/tickets use `user_id = null` (already supported by the data model). Anonymous free registrations use `event_registrations` with `user_id = null`.
- Always the facial price; member discount never applies.
- Name + email are collected for the guest: email on `event_orders.email` / `event_registrations.email`, name on `event_tickets.holder_name` / `event_registrations.holder_name` (the name feeds check-in and the post-event match list, ADR-024).

Rationale:

- Lets the corporate site drive ticket sales to a wider, account-less audience.
- The data model already anticipated nullable buyers (ADR-008 lineage).

Consequences:

- The public surface needs its own rate limiting and abuse protection.
- It must never leak app/user data; strict separation from authenticated endpoints.
- A public event page may later want SSR/SEO (currently deferred, ADR-001).

## ADR-018: Event capacity is a single optional gauge, counted live, confirmed-only

Decision: Give each event one optional capacity (null = unlimited). Compute sold-out live from confirmed registrations/tickets rather than maintaining a stored counter or holding seats at checkout. (Capacity lives per occurrence on `event_occurrences.capacity`, ADR-031.)

Model:

- A single integer gauge per event; no ticket tiers/types in MVP.
- Seats taken: free events count `registered` registrations; paid events count valid (paid) tickets. Subscriber and anonymous-iframe tickets share one pool.
- Sold-out is `seats_taken >= capacity`. Registration and checkout (subscriber and public) are refused with 409 `event_sold_out`.
- No checkout-time hold/reservation and no waitlist in MVP.

Rationale:

- A single gauge covers the overwhelming majority of events; ticket tiers would force a pricing/ticket refactor for little MVP value.
- Counting confirmed rows avoids a reservation table plus an expiry job, keeping the MVP simple.
- The product owner accepted a small oversell risk under concurrent checkouts in exchange for that simplicity.

Consequences:

- Under simultaneous checkouts on the last seats, an event can slightly oversell; operationally handled case by case.
- A checkout-time seat hold (TTL reservation) and a waitlist are deferred to backlog; both can be added without changing the gauge model.
- Capacity checks must be applied consistently across `/events/*` and `/public/*` registration and checkout paths.

## ADR-019: One controlled category taxonomy; interests are an embedding-only signal

Decision: Replace the free-text category fields with a single DB-managed, controlled taxonomy of categories shared by events and user preferences, and keep free-text `interests` as a separate signal that feeds only the embedding.

Model:

- A `categories` table (admin-managed, seeded, flat for MVP) with stable `slug`, `label`, `is_active`, `sort_order`.
- Events link via `event_categories` (many-to-many), with exactly one row marked `is_primary` for display; all rows feed filtering/matching. The old `events.category` text field is dropped.
- User preferences link via `user_category_preferences`; the old `user_profiles.preferred_categories text[]` is dropped.
- `user_profiles.interests` stays free-text and is used only as an embedding signal, never for hard filtering.
- The scraping LLM maps extracted events to known slugs; unknown values fall to admin review rather than minting categories.

Rationale:

- Filtering and recommendation candidate retrieval need a stable shared vocabulary; free text broke matching ("concert" vs "Concerts" vs "live music").
- A DB table lets the taxonomy evolve per launch without redeploying and gives the scraper a fixed mapping target.
- Multiple categories per event reflect reality (a concert that is also outdoors) and improve recall; the primary keeps display unambiguous.
- Keeping interests free-text preserves the embedding-based personalization already designed (Qdrant profile vector) without polluting the controlled vocabulary.

Consequences:

- A `GET /categories` endpoint feeds onboarding pickers and discovery filters; profile and event writes reference slugs/ids, not free text.
- Category hierarchy (parent/child) and per-city category sets are deferred but the table can grow into them.
- Seeding and curating the initial category list is an explicit pre-launch task.

## ADR-020: Notification providers — Twilio (WhatsApp) and Brevo (email), all channels at launch

Decision: Use Twilio as the WhatsApp BSP and Brevo for transactional email. Ship WhatsApp, email and in-app channels at launch (no phased rollout). Keep both providers behind the existing notification abstraction.

Rationale:

- Twilio: best developer experience and an immediate sandbox for testing; the per-message markup and US base are accepted trade-offs for delivery speed.
- Brevo: French company with EU data residency and a GDPR-friendly posture, fitting an EU product; transactional API + SMTP.
- The abstraction (`notification_deliveries.provider` / `provider_message_id`) keeps providers swappable, so picking convenience now does not lock the project in.

Constraints captured:

- Opt-in is collected in NewHere (onboarding checkbox + phone), not in WhatsApp; it must name WhatsApp and NewHere and be timestamped. State on `notification_preferences.whatsapp_enabled`, history on `consent_records`.
- The phone number is verified by OTP before WhatsApp sends (closes the previously open phone-verification gap).
- Proactive WhatsApp messages are outside the 24h window, so each notification type uses a pre-approved template; NewHere maintains a `message_templates` catalog. Free-form text only within 24h of a user-initiated message.
- Opt-out via STOP (Twilio/Meta) or in-app toggle records a withdrawal in `consent_records`.

Consequences:

- Because all channels launch together, Meta business verification, the Twilio WhatsApp sender, and template approvals are on the pre-launch critical path and must start early.
- A provider DPA and EU data-handling review are required before production (see 03 compliance).
- A future move to an EU-based WhatsApp BSP (e.g. 360dialog) or to SendGrid for a single Twilio bill remains possible without product changes.

## ADR-021: Alembic owns the business schema; FastAPI is the sole DB client; no RLS for MVP

> Amended by ADR-039: "Supabase owns auth/storage" → self-hosted GoTrue owns the `auth` schema; storage is MinIO/S3. FastAPI connects directly to PostgreSQL (no Supabase pooler).

Decision: Alembic, driven code-first from FastAPI's SQLAlchemy models, owns the `public` business schema and its migrations. The `auth` schema is owned by the identity service (GoTrue, ADR-039); `storage` is object storage (MinIO/S3), not a DB schema. FastAPI connects directly to PostgreSQL with a dedicated role and is the only database client. Row Level Security is not enabled on business tables for MVP.

Rationale:

- A single schema owner avoids the drift that dual ownership (Supabase CLI + Alembic) would cause.
- FastAPI is already the business core and only DB writer (ADR-003), so code-first models are the natural source of truth; migrations live with the code and run in CI/deploy.
- Since the frontend never touches the database directly, RLS would be redundant with the FastAPI gate and bypassed by the application's privileged role anyway; skipping it keeps the MVP simpler.

Model:

- `public` business tables: defined by SQLAlchemy models, migrated by Alembic.
- `auth`/`storage`: managed by Supabase; never migrated by NewHere. `users.auth_user_id` references `auth.users`; FastAPI creates the `public.users` row after sign-up.
- Connection: SQLAlchemy via the Supabase pooler with an application role, not PostgREST/Supabase data APIs.
- Tenant isolation (`city_id`) and RBAC are enforced in FastAPI code (ADR-013, ADR-014).

Consequences:

- Deploy must run `alembic upgrade` before starting the new app version; the Ansible deploy playbook owns this step, validated on staging first.
- Supabase-native conveniences tied to RLS (direct client access, auto-generated REST) are deliberately not used.
- If a future feature needs direct Supabase access (e.g. realtime), RLS and policy ownership must be reconsidered then.
- RLS is off but the schema must stay **RLS-ready**: every tenant- or user-owned row carries the discriminator a future policy would need (`city_id` for tenant data, an explicit owner `user_id` for user-owned data), and no design relies on data not present on the row. Enabling RLS later should be adding policies, not restructuring tables. Keep this in mind from the first migrations.

## ADR-022: Multilingual UI and content (fr/en/es), LLM-translated content pre-generated

Decision: Support French, English and Spanish across the UI and content. Each user picks a display language (`users.locale`) that drives the UI, content display and the language of every push. Translatable content (events, offers, partner profiles) keeps its authored text in a `source_locale`; other locales are stored in a generic `content_translations` table, pre-generated by an LLM worker on publish/approval.

Model:

- `users.locale` ∈ {fr, en, es}.
- `events`, `offers`, `partners` carry `source_locale`; `content_translations(entity_type, entity_id, field, locale, text, source, model, status, ...)` holds derived translations.
- Partner-authored content is translated automatically on publish; scraped events are translated when an admin selects/approves them. The worker mirrors the embedding job pattern; `pending` rows are the queue.
- Reads fall back to `source_locale` when a translation is missing or marked stale (`source_updated_at` older than the source change).
- Push localization: templated messages use the matching `message_templates` locale; free-text (e.g. offer broadcast, ADR pending) is translated to the recipient's locale before sending.

Rationale:

- A single generic translations table covers all current and future translatable entities without per-table migrations and keeps a status/trace per translation.
- Pre-generating on publish keeps reads fast and translation cost bounded and observable, consistent with the existing derived-data (embedding) pattern.
- Keeping the authored text as the source with fallback avoids blank content when a translation is missing.

Consequences:

- Source content edits must invalidate/regenerate affected translations (staleness via `source_updated_at`).
- Adding a 4th locale later is data/config, not schema change.
- Translation quality is LLM-dependent; a `source = 'human'` override path is allowed by the model for later correction.
- "Languages spoken" as a matching criterion is a separate concern from display language; it is used for event recommendation (ADR-030), not for this display-language decision.

## ADR-023: Event check-in by QR (self) with manual admin fallback; attendance feeds matching

Decision: Each occurrence (ADR-031) exposes one check-in QR that attendees with an account scan to self-check-in. The event admin can mark attendance manually, which is the only path for anonymous ticket holders. Confirmed attendance (`attended`) is the basis for the post-event match list.

Model:

- `event_occurrences.checkin_code` is encoded in the QR. `POST /occurrences/{id}/check-in` validates it and sets the caller's registration to `attended` with `checkin_method = 'qr'`.
- Attendance lives on `event_registrations` (accounts) and on `event_tickets` (`attendance_status`, `checked_in_at`, `checkin_method`) for anonymous holders; anonymous are marked `manual` by the admin.
- `event_tickets.holder_name` captures the anonymous holder's name for both check-in and the match listing.
- Only `attended` participants enter the post-event match list (ADR-024).

Rationale:

- A single event QR is the lightest setup for organizers (no per-attendee scanning station) and fits self-service check-in.
- Anonymous buyers have no app session, so a manual admin fallback is required; it also covers QR failures.
- Basing the match list on real attendance (not mere registration) keeps the social graph grounded in people who actually met.

Consequences:

- Match-list quality depends on check-in adoption; the decision accepts this (attendance-only, no registration fallback).
- The check-in code must be hard to guess/replayable-safe enough for MVP (per-event secret); stricter anti-fraud (rotating/geofenced codes) is deferred.

## ADR-024: Post-event matching replaces friend requests; reciprocal-any-type; anonymous match-only access

Decision: Replace the friend/contact-request model with post-event matching. After an occurrence (ADR-031), checked-in attendees see each other and express a typed intent (friend/pro/romantic); a reciprocal pair becomes a match regardless of type. Accounts and anonymous attendees are unified through an `event_participants` row, and anonymous attendees reach the matching surface via a scoped magic-link token.

Model:

- `event_participants` (one per checked-in attendee, `user_id` nullable) is the canonical identity matching points to; `is_matchable` reflects privacy settings.
- `match_intents` (from→to, `relationship_type`); a mirror intent creates a `matches` row keeping both sides' types. The `friendships` table and `/friend-requests` endpoints are removed.
- A match notifies both by WhatsApp + email in each one's locale (ADR-022).
- Anonymous: appearing in matching is opt-in — a checkbox at anonymous registration/checkout sets `is_matchable`; without it the anonymous attendee is not listed. `match_access_tokens` delivered by post-event email; the redeemed session is limited to matching and bypasses the subscription gate (ADR-016 exception). Match-notification channel/language for anonymous is an open question (see `question-to-newhere.md`).
- `user_blocks`/`user_reports` are kept; blocked users never appear in a match list.

Rationale:

- The product owner reframed social from request/accept to mutual matching, which is the value moment after meeting at an event.
- Reciprocal-any-type maximizes connections and avoids an awkward type-compatibility matrix; showing each side's chosen type preserves intent.
- A unified participant row cleanly mixes accounts and anonymous and is the natural carrier for privacy and the check-in link.
- Anonymous matching needs app access without forcing signup/subscription; a scoped token is the minimal safe surface.

Consequences:

- Matching depends on check-in (ADR-023): no attendance, no match list.
- The match-only token is a new auth surface; it must be tightly scoped, expiring, and rate-limited, and must never expose full app/user data.
- Anonymous attendees' names (`event_tickets.holder_name`) become visible to co-attendees — this must be disclosed at anonymous checkout/registration for consent (privacy/GDPR).
- "Languages spoken" feeds event recommendation (ADR-030), not this social-matching flow, at MVP.

### ADR-024 amendment — participant-first attendance (one admission table)

The original build kept attendance in **two** tables (`event_registrations` free, `event_tickets` paid)
and materialized an `event_participants` row only **at check-in** — so paid buyers were never wired into
check-in/matching, and attendance/check-in/opt-in were duplicated. Fixed by making `event_participants`
**the single admission/attendance record**, created at registration (free) or at payment (paid):

- **`event_participants`** carries `access` ('free'|'paid'), `email`, `is_matchable`, `status`
  ('registered'|'cancelled'), `attendance_status`, check-in fields, `qr_code`, rating. Unique
  `(occurrence_id, user_id)` + `(occurrence_id, email)` — which also makes double-attendance impossible.
- **`event_tickets` is dropped**; **`event_registrations` is dropped**. `event_orders` stays as the
  PAYMENT record only (gains `holder_name`, `match_opt_in`, `participant_id`); on payment,
  `complete_order` materializes the paid participant.
- **A free registration is blocked on a paid event** (`event_not_free`).
- **Matching opt-in is per-event, free or paid**: set via `match_opt_in` at register/checkout, or toggled
  any time through `POST /occurrences/{id}/matchable` (sets `is_matchable`) — surfaced as a per-event
  checkbox on the member's admissions list.
- **A match reveals contact channels.** A reciprocal match doesn't only notify — it unlocks the other
  person's contact: for an account, the profile channels `phone`/`whatsapp`/`telegram`/`instagram` (on
  `users`), gated by `social_visibility` (`matches_only` default reveals to matches; `never` hides even
  from matches; a blank channel isn't shared); for an anonymous attendee, just the email they gave at
  registration. Surfaced in `GET /matches` (`contact` block) and in the match notification (the only
  channel for the anonymous side). The OTP verification (ADR-020) governs platform-*sent* WhatsApp, not
  displaying a user's own handle, so it does not gate the reveal. `matching.contact_of(participant)` is
  the single reveal helper.
- **Matching is post-event**: since participants now exist *before* attendance, the matching/listing/
  rating/prompt queries filter `attendance_status='attended'`. `sync_participant_on_attendance` is gone
  (check-in just mutates the row); `_participant_email` reads `participant.email` directly.
- Downstream simplifies: capacity = one count over participants; anonymous holder name is
  `event_participants.display_name` (the consent disclosure note above now points here, not
  `event_tickets.holder_name`); admin attendance marks a `participant_id`; `/me/registrations` returns
  both free and paid with an `access` field.

Full write-up (motivation, before/after, lifecycle, the `attended`-filter risk, migration): see
`ATTENDANCE-PARTICIPANT-FIRST.md` at the repo root.

## ADR-025: Promo codes are NewHere-owned with mirrored Stripe coupons (hybrid)

Decision: Model promo codes in NewHere (`promo_codes` + `promo_code_redemptions`) for ownership, affiliation attribution and usage tracking, and apply the discount at Stripe Checkout via a mirrored Stripe coupon/promotion code. Codes come in two kinds — `account_signup` (subscription discount) and `event_payment` (event ticket discount, usable by anonymous buyers) — and support a percent or fixed-amount discount.

Rationale:

- Partner-generated codes and affiliation attribution need a NewHere-owned record; pure Stripe promotion codes give no partner ownership or attribution.
- Letting Stripe apply the discount reuses its validity/usage/anti-abuse machinery instead of reimplementing it in-app.
- Both payment flows already run through Stripe Checkout (ADR-008), so a mirrored coupon plugs in cleanly.

Model:

- `promo_codes`: kind, owner (`owner_partner_id` null = NewHere), `discount_type` percent|amount + value, optional `event_id`/`city_id` scope, `max_uses`/`used_count`, validity window, `stripe_coupon_id`.
- Checkout endpoints (`/billing/create-subscription-checkout`, `/occurrences/{id}/checkout`, `/public/occurrences/{id}/checkout`) accept an optional `promo_code`.
- Anonymous event-payment redemptions have `user_id = null`. A subscriber's promo **stacks** on top of the member discount (member-discounted price, then the promo); anonymous buyers have no member discount (not subscribers) and just get the promo off the facial price.

Consequences:

- Code creation must stay in sync with Stripe (create/disable the coupon); a failed mirror must block activation.
- `used_count` is enforced NewHere-side and should reconcile with Stripe usage to avoid drift.
- Partner-created codes need back-office limits/approval to prevent abuse (deferred policy detail).

### ADR-025 wiring (real Stripe prepared offline, ADR-058)

- `create_promo` (`services/promo.py`) creates the code **disabled**, mirrors a Stripe coupon
  (`create_coupon` on the payment provider), stores `stripe_coupon_id`, then activates — a failed
  mirror leaves it disabled (activation blocked). `disable_promo` deletes the coupon. Seam route
  `POST/DELETE /admin/promos` (admin UI deferred).
- At checkout the promo is applied **by Stripe** via `discounts=[{coupon: stripe_coupon_id}]`. Key
  subtlety for tickets: the **member discount is NewHere-local** (goes into the Stripe line-item
  `unit_amount`), the **promo is the coupon** — so we send the *member-discounted base* to Stripe and
  let the coupon apply the promo, never pre-discounting twice. The order still records the final
  amount paid. Subscriptions have no local pre-discount, so the coupon applies to the Price directly.

## ADR-026: Back-office offer broadcast — email free-text, WhatsApp templated, localized, audience-filtered

Decision: NewHere admins can push an offer to a selected audience from the back-office. The audience is all users, a manual subset, or filtered (city, preferred categories, language). On email the admin's free text is sent, translated per recipient; on WhatsApp an approved template is used with a translated offer variable. The send reuses the notification abstraction (one `notifications` row per recipient) and is audited in `offer_broadcasts`.

Rationale:

- WhatsApp policy (ADR-020) forbids proactive free-text, so broadcasts must split: free text on email, approved template on WhatsApp. This keeps the feature compliant.
- Reusing `notifications`/`notification_deliveries` keeps delivery, retries and tracking uniform; `offer_broadcasts` adds the campaign-level audit.
- Per-recipient localization (ADR-022) means the free text is translated at send time into each user's locale.
- Audience filters (city, categories, language) make a local offer relevant instead of spamming everyone.

Consequences:

- A "new offer" WhatsApp template must be authored and approved (pre-launch, with the other templates).
- Free-text email translation happens at send time and adds LLM cost per broadcast; large audiences should batch.
- The audience filter is stored as JSON for flexibility; heavy segmentation can move to a dedicated model later.

## ADR-027: Optional 1-5 ratings for offers and events

Decision: Both offers and events carry an optional 1-5 star rating. Offer ratings stay on `offer_redemptions.rating/comment`, prompted after the user marks an offer as used. Event ratings live on `event_participants` (so checked-in accounts and anonymous attendees can both rate), prompted after the post-event match message.

Rationale:

- Ratings are lightweight quality signals; reusing existing rows (`offer_redemptions`, `event_participants`) avoids new tables.
- Putting the event rating on `event_participants` naturally limits it to actual attendees and includes anonymous holders via their match-only access.

Consequences:

- Ratings are optional and unverified beyond attendance/redemption; aggregate display and abuse handling are deferred.
- A 4th rateable entity later (e.g. partner) would follow the same per-relationship-row pattern.

## ADR-028: ML and scraping stack — BGE-M3, BGE-reranker-base, Mistral Small, Crawl4AI+Playwright; Sentry client-side; no Redis

Decision: Fix the MVP ML/scraping stack to BGE-M3 (embeddings) and BGE-reranker-base (reranking) as CPU FastAPI services, Mistral Small as the LLM, and Playwright + Crawl4AI for scraping. Client-side errors are tracked with Sentry. Redis is not used at MVP.

Rationale:

- BGE-M3 + BGE-reranker-base run well on CPU and cover the embedding+rerank pipeline without a GPU; consistent with the rule that the LLM is not the matching engine (the LLM only explains/structures/translates).
- Mistral Small is a small, cheap model sufficient for scraped-event structuring, translation (ADR-022) and recommendation explanations.
- Playwright handles JS-heavy pages; Crawl4AI converts to markdown for LLM structuring.
- Sentry client-side gives immediate frontend error visibility; heavier server-side dashboards (Grafana) are deferred to keep the MVP lean.
- No Redis at MVP: n8n runs without queue mode until volume justifies the added moving part.

Consequences:

- `embedding_jobs.embedding_model` / `indexed_entities.embedding_model` carry 'bge-m3'; the reranker is applied in the recommendation path after Qdrant retrieval.
- Adding Redis (n8n queue mode, caching) and server-side monitoring are explicit scale-up steps, not MVP work.
- Model choices are swappable; they are pinned here only to remove ambiguity, not as a long-term lock-in.

Note: the WordPress public surface (replacing billetweb) is a related v0.3 item still to be decided.

## ADR-029: Scraped-event de-duplication by embedding similarity with date/city pre-filter; discards are logged, never hard-deleted

Decision: De-duplicate scraped events with embedding similarity (BGE-M3) after a pre-filter on city plus a close date window, comparing title/description/venue. Above the threshold the scraped event is flagged as a duplicate suggestion for the admin (no auto-merge). Discarded duplicates are retained and logged, never hard-deleted.

Rationale:

- A blocking key (city + date window) keeps the similarity search cheap and cuts false positives, then cosine similarity catches re-phrasings that pure rules miss; this reuses the existing BGE-M3/Qdrant stack (ADR-028).
- Admin confirmation fits the no-auto-publish rule (ADR-009); dedup only proposes.
- Keeping a discard trail gives auditability and lets a wrong discard be recovered.

Model:

- `scraped_events.duplicate_status` ∈ {unique, duplicate_suggested, discarded_duplicate}, with `duplicate_of_event_id` and `similarity_score`.
- Multiple sources for one event are several `scraped_events` rows sharing `candidate_event_id`.
- Discards are logged: `job_logs` for automatic detection, `admin_audit_logs` when an admin trashes a candidate. The `scraped_events` row itself is kept as the record.

Consequences:

- The similarity threshold needs tuning; too low floods review, too high lets duplicates through. It is a config value, revisited with real data.
- Embedding/dedup runs at ingestion before admin review, so the queue already carries the duplicate suggestion.

## ADR-030: Spoken languages as an event-recommendation signal

Decision: Add spoken languages to the user profile (`user_profiles.spoken_languages`) and to events (`events.languages`, the languages of the organizers/at the event), and use their overlap to boost/filter event recommendations. This is the user↔event matching only; it is not used for user↔user social matching at MVP, and it is independent of the display language (`users.locale`, ADR-022).

Rationale:

- A newcomer who practices a language wants events held in that language surfaced; the v0.3 diagram carries the field on both profile and event, which points to recommendation use.
- Keeping it separate from `locale` avoids conflating "language I read the app in" with "languages I can socialize in".
- Reusing the recommendation path (Qdrant payload `languages` + reranking) means it's a filter/boost, not a new engine, consistent with ADR-028.

Consequences:

- The event Qdrant payload includes `languages` so retrieval can filter/boost on it.
- Social matching (ADR-024) does not use languages for MVP; this can be added later if useful.
- Language values should be a small controlled set (aligned with the supported locales plus any others organizers declare).

## ADR-031: Event = definition + occurrences; everything dated keys off the occurrence

Decision: Model an event as a definition (`events`) plus one or more dated occurrences (`event_occurrences`). A non-recurring event has exactly one auto-created occurrence; a recurring one uses a simple preset (weekly/monthly until a date). Registration, capacity, check-in, attendance, participants and matching all reference the occurrence, never the event. Occurrences are generated over a bounded horizon with a periodic job to extend it.

Rationale:

- Capacity (ADR-018), check-in (ADR-023) and matching (ADR-024) are inherently per-gathering; keying them on the occurrence makes recurring events work with no conceptual change.
- Keeping shared data (title, description, pricing, languages, translations) once on the event avoids duplicating it across many dates — a key win over "each occurrence is a full event row".
- Forcing every event to have ≥1 occurrence gives a single code path (no recurring/non-recurring branching).
- A bounded generation horizon plus a rolling extension job avoids both unbounded row growth and a hard end-date wall.

Model:

- `events`: definition + `recurrence_type` ('none'|'weekly'|'monthly') + `recurrence_until`; status is the definition lifecycle.
- `event_occurrences`: `start_at`/`end_at`, per-date `capacity` and `checkin_code`, status ('scheduled'|'cancelled').
- `event_registrations`, `event_orders`, `event_tickets`, `event_participants`, `match_intents`, `matches` all reference `occurrence_id`. `content_translations` stays on the event. Promo codes scoped to an event apply to its occurrences.
- API: registration/checkout/check-in/participants/matching/rating are `/occurrences/{id}/...`; `/events/{slug}` returns the definition + upcoming occurrences.

Consequences:

- Editing the event definition (title, description, pricing, languages…) applies to all occurrences (it lives once on the event); translations are regenerated on change.
- A single occurrence can be cancelled (status) without ending the series; cancellation produces the list of paid attendees to refund (from that occurrence's tickets), logged in `admin_audit_logs`, and refunds are issued via Stripe.
- The generation horizon and the extension job cadence are config; presets only (RRULE deferred).
- Qdrant indexes the event with upcoming-occurrence dates in the payload (see Qdrant event payload), rather than one vector per date.

### ADR-031 amendment — explicit (custom) occurrence dates

The weekly/monthly presets only repeat the *same* weekday/day-of-month, so they can't express
multi-weekday or irregular schedules (e.g. *Mon + Wed every week + a one-off Friday in two weeks*).
The occurrence model already supports any set of dates (each occurrence is an independent row), so we
expose that at creation instead of growing the recurrence engine:

- `POST /events` accepts **either** a single `start_at` (+ optional `recurrence_type` preset) **or**
  an explicit `occurrences: [{start_at, end_at?}]` list — exactly one is required (schema validator).
- An explicit list creates one occurrence per date and stores the event as `recurrence_type='none'`,
  so the rolling-horizon job (which only processes `recurrence_type != 'none'`) never extends or
  clobbers custom dates. Capacity is shared across the dates (per-date capacity not exposed here).
- Frontend: the event form has a "Dates personnalisées" toggle — a dynamic add/remove list of
  datetime inputs — that swaps the single-date + recurrence controls for the explicit list.
- Still deferred: full RRULE, and add/remove of occurrences on an *existing* event (the model allows
  it, mirroring cancel-occurrence; not built yet).

## ADR-032: Frontend styling — Tailwind + shadcn/ui with a centralized, swappable design-token layer

Decision: Style the frontend with Tailwind and use **shadcn/ui** for component primitives. Design tokens (colors, spacing, typography, radii) are centralized in the theme via CSS variables. There is no design system yet; one is expected soon, so the visual layer must be reskinnable with minimal churn.

Rationale:

- shadcn/ui copies component source into the repo (we own the code; not a locked dependency), is built on Radix + Tailwind, and themes via CSS variables — so adopting the incoming design system is remapping tokens/variables and adjusting the copied components, not a rewrite.
- Centralizing tokens + keeping a thin owned component layer lets the new system map onto the tokens without touching feature logic.

Consequences:

- Components are added via the shadcn CLI into the project (e.g. `components/ui`) and customized in-repo.
- No ad-hoc color/size/spacing literals in components; everything references the theme tokens / CSS variables.
- When the design system arrives, expect a token/variable remap + a pass over the copied primitives, not a feature rewrite.

## ADR-033: Secrets management — local .env, staging/prod via Ansible Vault

Decision: Local development uses a gitignored `.env` plus a committed `.env.example` template. Staging/production secrets live encrypted in Ansible Vault and are injected as environment variables at deploy. Real secrets are never committed.

Rationale:

- Ansible already provisions/deploys (ADR-011), so Vault adds no new moving part and keeps secrets with the infra-as-code.
- `.env.example` documents required variables without exposing values.

Consequences:

- The repo enforces that `.env` and vault plaintext are gitignored; CI/secret-scanning should flag leaks.
- Secret rotation is a Vault re-encrypt + redeploy; document the procedure.
- A move to an external secrets manager (Vault HashiCorp, Infisical) remains possible at scale.

## ADR-034: API versioning via request header

Decision: Version the API through a request header (`X-API-Version`, or an `Accept` media type such as `application/vnd.newhere.v1+json`); URLs stay unversioned. MVP exposes version 1; when absent the current stable version is assumed.

Rationale:

- Keeps URLs stable (important for the public WordPress/iframe surface) while allowing contract evolution.
- A breaking change bumps the version; the previous one is supported for a deprecation window.

Consequences:

- The version negotiation and a default must be implemented centrally in FastAPI; responses echo the served version.
- Clients (SPA, iframe, n8n) send the header explicitly; missing-header behavior is documented.
- Tests cover at least the current version; deprecation/sunset of an old version is an explicit, announced step.

## ADR-035: Error handling — RFC 9457 Problem Details (API) + global handling (frontend)

Decision: The API returns errors as RFC 9457 Problem Details (`application/problem+json`) with `type`, `title`, `status`, `detail`, `instance`, plus a stable machine-readable `code` and an optional `errors` array for field validation. FastAPI exception handlers map domain and validation errors to this shape and never leak internals or stack traces. The frontend handles `problem+json` uniformly (inline/field errors + toast) behind a global error boundary, and reports unexpected errors to Sentry (ADR-028).

Rationale:

- A single standard envelope makes client handling and logging uniform; stable `code`s (e.g. `event_sold_out`) are reused across endpoints.
- Hiding internals avoids leaking implementation details to public/anonymous surfaces.

Consequences:

- Domain errors carry a stable `code`; the set of codes is documented in the API contracts.
- The frontend distinguishes expected errors (shown to the user) from unexpected ones (boundary + Sentry).
- Webhooks (Stripe/WhatsApp) keep provider-expected responses, not Problem Details.

## ADR-036: Source-agnostic ingestion abstraction (normalized contract + adapters + sources registry)

Decision: Ingestion is an abstraction, not just per-site scrapers. Any source feeds candidate events through a single **normalized contract**; a **source-type-agnostic adapter interface** (`fetch → extract → normalize → emit`) handles the source-specific part; sources are declared in a **`sources` registry** in the DB. The downstream pipeline (LLM structuring with Mistral Small, de-duplication ADR-029, translation ADR-022, admin review ADR-009) is fully generic and never source-specific.

Model:

- **Normalized candidate contract**: the canonical shape every adapter emits (title, description, start/end, venue/address, price/free, category hints, language, source_url, raw payload). Validated at `/internal/scraped-events`; stored in `scraped_events`.
- **Adapter interface**: per source *type* — `scraper` (Playwright/Crawl4AI for web), and later `ics` (calendar feeds), `api` (partner/external APIs), `manual` (CSV/back-office import) — all emitting the same contract.
- **`sources` registry** (DB, config-driven): name, type, adapter_key, `config` jsonb (URLs/selectors/auth/pagination), schedule, `is_active`, `city_id`. Adding a source = a row + (if a new type/site) an adapter; activatable from the back-office, no redeploy.
- n8n triggers ingestion runs per source on schedule; the adapter logic runs as a FastAPI worker (ADR-004/037 lineage).

Rationale:

- A stable normalized contract decouples "where data comes from" from "how it's processed", so any site — or non-web source later — plugs in without touching the pipeline.
- A DB registry makes sources operable (enable/disable/retune) without code changes.

Consequences:

- Adapters are independently testable with fixtures against the contract; a source change breaks only its adapter.
- The contract is the single validation point; malformed candidates are rejected/queued for review.
- New source *types* (ics/api/manual) are new adapters implementing the same contract, not pipeline changes.

Update (2026-06-18) — **runs are idempotent + fetches are incremental** (so a source can be re-run, and a future n8n cron can loop, without recreating queue rows or re-paying the LLM):

- **Idempotency (storage side, source-agnostic)**: a candidate is keyed by `(source_id, source_url)`. `ingest_candidates` skips any candidate whose `source_url` was already ingested for that source (across pending **and** already-reviewed rows), and also de-dups repeats within a single batch. `run_source` applies the same filter *before* the LLM categorization step so already-seen events don't re-pay Mistral. Direct `/scraped-events` posts (no `source_id`) keep their prior behaviour — there's no stable per-source identity to dedup on. This is distinct from the ADR-029 *similarity* dedup (which flags likely duplicates of **published events** for human review); idempotency prevents re-ingesting the **same source record** at all.
- **Incremental fetch (adapter side, optional)**: an adapter may expose a date floor so it never pulls the past. The Opendatasoft adapter takes `config.min_date_field`; when set, it ANDs `<field> >= date'<today>'` (ODSQL date literal) onto the static `where`, so only today-or-later records are fetched. The Occitanie/Montpellier source uses `min_date_field="date_debut"` + `order_by="date_debut asc"` (soonest upcoming first). Sources with a true *modification* timestamp could later watermark on `sources.last_run_at` instead; this dataset only exposes event dates, so the realistic increment is a date-of-event window. On a re-fetch of an already-seen-but-edited record we currently **skip** (no refresh of the pending row) — a later enhancement can refresh `extracted_json` in place.
- **Scheduling (deploy-managed systemd timer, not n8n yet)**: `Source.schedule` (cron) is the per-source cadence and is now *executed*, not just displayed. `POST /internal/sources/run-due` (internal key) iterates active sources and runs each whose schedule is due — "due" = the most recent cron tick (`croniter(schedule, now).get_prev`) is after `last_run_at`, so a coarse timer still honors a finer schedule. A **systemd timer** (rendered by Ansible in `deploy.yml`: `newhere-scrape.{service,timer}`, gated by `enable_scrape_timer`) ticks **daily at 07:05 UTC** and curls run-due with the internal key. Cadence at launch is **weekly per source**, spread onto distinct weekdays (`0 7 * * <N>`) so they don't all run the same day (Occitanie = Monday). Per-source best-effort (one failure doesn't abort the tick) and idempotent downstream, so re-ticks never duplicate. Mirrors the ADR-050 "idempotent internal sweep + deploy-time cron" pattern; n8n (ADR-004) stays the heavier future option (retries/observability/multi-type). Fixture/offline sources carry `schedule=null` (manual-only).
- **Pagination (no silent caps)**: ODS v2.1 `/records` caps `limit` at 100 and `offset+limit` at 10000 (beyond that the `/exports` API is required). The adapter therefore **paginates** by `offset` in pages of `page_size` (≤100) until a short page, pulling *all* matching records rather than a silent first-page slice. `config.max_records` is a safety ceiling (`limit` is kept as a backward-compatible alias); hitting the ceiling or the 10k window is **logged** (`opendatasoft_window_truncated`), never silent. The Montpellier source today has 27 records total / 21 upcoming — one page — but the loop makes any larger source correct without config changes. **Dev page cap**: `settings.ingestion_max_pages` (env `INGESTION_MAX_PAGES`, `2` in dev via `.env.example`, **unset in staging/prod** = no cap) limits the number of paginated requests so local test loops don't pull a whole history; a source's own `config.max_pages` overrides it. Reaching the cap logs `opendatasoft_page_cap`.

## ADR-037: One React app for user, partner and admin surfaces, role-gated and lazy-loaded

Decision: The user app, the partner dashboard and the admin back-office are the same React Router v7 SPA (same auth — self-hosted GoTrue, ADR-039 — and same FastAPI). Surfaces are gated by role (ADR-014) and split with route-level lazy loading / code-splitting so each audience only downloads its bundle.

Rationale:

- One app means one auth, one build, one deploy, shared components/types — fastest path for the MVP team.
- Lazy loading keeps the user bundle small even though partner/admin code lives in the same project.

Consequences:

- Partner/admin routes are role-gated client-side AND enforced server-side in FastAPI (deny-by-default, ADR-014); the client split is for bundle size, never for security.
- Admin/partner chunks are lazily imported so a normal user never loads them.
- If a surface later needs a very different lifecycle, it can be extracted into its own app without changing the API.

## ADR-038: Product analytics via a generic event-log abstraction, Mixpanel later

Decision: Instrument success metrics through a generic product-event logging abstraction (emit named events with properties) that is vendor-neutral now and wired to Mixpanel later. Do not couple product code to a specific analytics vendor.

Rationale:

- The vision lists success metrics (onboarding completion, notification clicks, registrations, return) but no tooling; a thin abstraction lets instrumentation start now and the vendor be chosen/swapped later.
- Mirrors the notification-abstraction philosophy (don't couple product logic to a provider).

Consequences:

- A small `track(event, props)`-style API on both frontend and backend; events buffered/forwarded by an adapter (Mixpanel adapter added later).
- Until the vendor is wired, events can land in logs; the event schema (names/props) should be defined up front so backfill is possible.
- This is product analytics, separate from operational logs (`job_logs`, `webhook_logs`) and from Sentry error tracking.

## ADR-039: Self-host identity (GoTrue) and object storage (MinIO); drop managed Supabase for MVP

Decision: Replace managed Supabase with self-hosted, open-source components on our own infrastructure. Identity is **GoTrue** (`supabase/auth`, MIT) running in a container against our own PostgreSQL; it owns the `auth` schema and issues JWTs (HS256, shared secret) that FastAPI verifies. Object storage is **MinIO** (S3-compatible), swappable for S3/R2 with no code change. No Supabase account or subscription is required. This amends ADR-005 (data store is plain PostgreSQL, not Supabase-managed) and refines ADR-021/037 (auth schema owned by GoTrue, "same auth" = same GoTrue).

Rationale:

- The app already uses none of Supabase's data conveniences — RLS is off, PostREST unused, FastAPI is the only DB client (ADR-003) — so Supabase only provided Auth + Storage. Both have first-class self-hostable equivalents.
- GoTrue is the same engine Supabase Auth is built on; self-hosting keeps email/password, magic link, OAuth and phone OTP without vendor lock-in or cost, and the existing `AuthProvider` port makes the swap near drop-in (HS256 verify instead of the previously-planned JWKS).
- `netlify/gotrue` is abandoned; the maintained fork is `supabase/auth` (ex-`supabase/gotrue`).

Consequences:

- GoTrue owns the `auth` schema in the same Postgres (pre-created on init); Alembic still owns `public` (ADR-021). `users.auth_user_id` references the GoTrue user id.
- The Supabase post-signup trigger is replaced by `POST /auth/sync`: after a GoTrue login the frontend calls it; FastAPI provisions the matching `public.users` row (+ profile + notification prefs), idempotently. The endpoint is exempt from the subscription gate.
- WhatsApp remains a notification channel (Twilio, ADR-020), independent of auth; auth only needs phone OTP (Twilio), deferred to M5.
- Storage backends are referenced by URL only (`images.url`, `users.avatar_url`); uploads go direct-to-storage via presigned PUT URLs (`POST /uploads/presign`). Backups (ADR-012) target MinIO/S3 instead of Supabase Storage.
- Real SMTP (Brevo) must be wired for email confirmation/magic link in production; local dev uses `GOTRUE_MAILER_AUTOCONFIRM`.

## ADR-040: Dev notification transport (all channels → email via Mailpit) + MJML email templates

Decision: Until real provider credentials exist (Brevo/Twilio), the notification layer has a
dev transport that sends **every channel as an email** to a local mail catcher (**Mailpit**),
so WhatsApp/push are simulated as email and viewable at http://localhost:8025. The channel is
selected by `notification_transport` (`stub` | `dev_email` | `real`); tests force `stub`
(offline). GoTrue auth emails (magic-link/recovery) are routed to the same Mailpit. **All
outgoing emails are generated with MJML**, compiled by `mrml` (Rust→Python, no Node at
runtime), from **flat template files** under `backend/app/templates/email/` named
`<key>.<locale>.mjml` (+ a generic `_default.<locale>.mjml` fallback). This does not change the
channel-agnostic notification abstraction (ADR-007/020) — it is a provider implementation and
dev tooling.

Rationale:

- We can build and demo the full notification UX (localized, responsive emails) with zero
  external accounts; switching to real channels later is just `notification_transport=real`.
- MJML gives responsive, client-safe HTML; flat per-(type, locale) files keep templates easy to
  read/translate and decouple email markup from Python code.
- `mrml` compiles MJML in-process and offline, so CI and tests need no Node.

Consequences:

- `NotificationProvider.send(...)` gains an optional `html`; `dispatch` renders the MJML HTML
  (subject = the notification's localized `title`, text part = `body`) and reflects the result
  status (`failed` records `failed_at` + `error_message`). Opt-ins are still honored: a disabled
  channel sends nothing, even simulated.
- New deps: `mrml`, `jinja2` (variable substitution). No new DB tables/migrations.
- Real path (Brevo email / Twilio WhatsApp approved templates) stays `TODO(real)` behind the
  same port; for WhatsApp the MJML HTML is ignored in favor of the approved template (ADR-020).

## ADR-041: Partner self-service onboarding via invitation magic link; partner events governed by the partner's city

Decision: A NewHere admin onboards a partner from the back-office: create the partner, then
generate a **token invitation** (a `/partner/accept?token=…` magic link, optionally bound to an
email and emailed). The invitee opens the link, which is a **registration page**; on sign-up the
token is consumed and creates the `organization_members` row that grants the partner role (no
subscription needed — partner roles bypass the access gate, ADR-016). Invitations live in
`partner_invitations` (token, optional email binding, role, status, 14-day expiry). Separately,
for event create/edit, **city authorization for a partner is governed by the partner's own city**,
not the user's `users.city_id` (a GoTrue-onboarded partner has no home city); platform admins stay
limited to their granted city (`assert_same_city`). On accepting, the user's home city defaults to
the partner's city if unset.

Rationale:

- Partners are not subscribers; account creation alone must not grant app access, but accepting an
  invitation is the legitimate, auditable path to partner access.
- Basing partner authority on the partner's city (not the user's home city) avoids the "Resource
  belongs to another city" dead-end while keeping tenant isolation (ADR-013/014).

Consequences:

- New table `partner_invitations`; endpoints `POST /admin/partners`, `GET /admin/partners` (with
  members + pending count), `POST /admin/partners/{id}/invite`, `GET /partner/invitations/{token}`
  (public — token is the secret), `POST /partner/invitations/accept`.
- Invitation emails are generated via the MJML/dev-email path (ADR-040); the admin UI also shows a
  copyable link.
- A future multi-city partner would need visibility widened to managed-partner cities (out of MVP).

## ADR-042: User stories are covered by API integration tests; browser e2e is deferred

Decision: Product **user stories** are tested as **API-level integration tests** (pytest +
FastAPI `TestClient` against a real Postgres test DB with SAVEPOINT rollback, in-memory Qdrant,
stub providers — `backend/tests/conftest.py`). Because all business logic lives in FastAPI
(ADR-003), a single test can drive a whole story end-to-end (signup → pay → register → check-in)
without a browser. Each story is one `@pytest.mark.story` test under `backend/tests/stories/`,
named `test_story_<role>_<goal>` with the story as its docstring, anchored to a criterion in
`08-acceptance-tests.md`. The auth seam is `POST /auth/sync` with a stub token (DevAuthProvider,
ADR-039) standing in for "just signed up via GoTrue". **Every new feature ships with a story.**
Full browser e2e (Playwright) is deferred to at most one happy-path smoke when the UI stabilizes —
never per feature.

Rationale:

- Integration tests give story-level confidence at unit-test speed/cost; they already exercise
  HTTP → RBAC → DB → providers. Browser e2e is slow, flaky and redundant for a thin SPA whose
  logic is server-side.
- Anchoring to `08-acceptance-tests.md` keeps the catalog of stories and the test suite aligned.

Consequences:

- `pytest -m story` (and `make stories`) runs the story catalog; stories also run in the normal suite.
- Helpers in `conftest.py`: `Actor` (auth+version-aware client wrapper), `signup()`,
  `actor()`, `published_occurrence`.
- GoTrue's own signup/login is covered separately (provider unit tests + optional Playwright smoke).

## ADR-043: Logging with structlog — console in dev, JSON in prod, export-ready

Decision: Use **structlog** for operational logging, configured once in `app/core/logging.py`.
A single pipeline renders **console** (human-readable, colored, verbose) in dev and **JSON**
(one object per event) in prod, selected by `LOG_FORMAT` (`console` | `json`) with `LOG_LEVEL`
(and `LOG_SQL` to echo SQLAlchemy). Logs go to **stdout**; shipping to a log backend
(Loki/Grafana, ELK, Datadog…) is done by scraping container stdout — no app change. uvicorn and
SQLAlchemy logs are routed through the same formatter. A `RequestLogMiddleware` binds a
`request_id` (contextvars) for the whole request so every line correlates, logs one access line
(method/path/status/duration_ms), and returns it as `X-Request-ID`. `get_logger()` stays a
stdlib logger so existing call sites (`extra={"extra_fields": {...}}`) are unchanged.

Rationale:

- structlog is the de-facto Python structured-logging library; same source → readable dev output
  and machine-parseable prod output, which is exactly what "verbose in dev, exportable later"
  needs. JSON-on-stdout keeps the app decoupled from any specific log vendor (ADR-038 keeps
  *product* analytics separate; this is operational logs only).
- A correlated `request_id` makes traces usable across services and export tools.

Consequences:

- New dep `structlog`; new settings `log_level` / `log_format` / `log_sql`.
- Sentry (client errors, ADR-028) and `track()` analytics (ADR-038) remain separate concerns.
- Future: a server-side dashboard (Grafana/Loki) just consumes the JSON stdout; nothing to rewrite.

## ADR-044: Server-state via TanStack Query; client state via Context/Zustand (not Redux)

Decision: The frontend uses **TanStack Query** (`@tanstack/react-query`) as the cache layer for
**server state** (anything fetched from the API). Hooks live in `frontend/src/lib/queries.ts`
and wrap `apiFetch` (transport unchanged); a single `QueryClient`
(`frontend/src/lib/query-client.ts`, wired in `root.tsx`) sets `staleTime: 30s`,
`refetchOnWindowFocus: false`, and **no retry on 4xx** (a 402 gate / 401 / 404 isn't transient).
Mutations invalidate precise query keys instead of manual `reload()`. **Client/UI state** stays in
React Context (`AuthProvider`, `I18nProvider`); if it grows, use **Zustand** — **not Redux**
(too much ceremony for the little global client state NewHere has).

Rationale:

- The real pain is server-state caching/dedup/invalidation, which Query solves directly: dedup by
  key (also collapses the dev React-StrictMode double-fetch to one request), stale-while-revalidate,
  and targeted invalidation after register/check-in/subscribe.
- Compatible with ADR-003: a cache of API *responses* is not business logic (which stays 100% in
  FastAPI). Sentry (ADR-028) and product analytics (ADR-038) remain separate concerns.

Consequences:

- New dep `@tanstack/react-query`. **All audience surfaces are now migrated** — `/app`, check-in
  manage, partner, admin, public-event, partner-accept, checkin-scan. The only remaining raw
  `apiFetch` calls are non-cacheable commands or RR `clientLoader` reads: the public-event widget's
  initial load (RR framework loader, idiomatic for the iframe), the partner check-in occurrence
  resolution (resolve + navigate), and the partner-accept token-consumption sequence (auth sync +
  accept, with auth side effects). Reads through Query; commands stay imperative.
- Query hook unit tests use a per-test `QueryClient` (see `frontend/src/lib/queries.test.tsx`).

## ADR-045: Error taxonomy — central code catalog; frontend maps codes to messages

Decision: The Problem Details `code` (ADR-035) is the stable machine contract, so codes must be
**specific** (one situation = one code). A central catalog `app/core/errors.py`
(`ERROR_CATALOG: code → (status, title, default_detail)`) is the single source of truth; raise via
`problem("code", detail?)` instead of building `ProblemException` inline. The previously
overloaded `not_found` (24 uses) is split per resource — `occurrence_not_found`, `event_not_found`,
`event_not_published`, `registration_not_found`, `partner_not_found`, `invitation_not_found`,
`order_not_found`, `subscription_not_found`, `scraped_event_not_found`. The frontend maps each code
to a user-facing message (`frontend/src/lib/errors.ts` → `errorMessage(err)`), **FR-only for now**
(i18n later, ADR-022), falling back to the server `detail`/`title`.

Rationale:

- A reused/vague code (e.g. register returning `not_found` for both "occurrence missing" and "event
  draft") prevents the client from reacting precisely and yields confusing messages. Specific codes
  fix both the UX and any programmatic handling.
- A catalog keeps codes unique, documented, and greppable; `problem()` keeps call sites terse.

Consequences:

- `app/core/problem.py` (handlers) unchanged — `problem()` builds the same `ProblemException`.
- New code MUST add its code to the catalog and a FR message to `errors.ts`. Codes are covered by
  `tests/test_errors.py` (catalog integrity) and asserted in stories (e.g. typed register errors).

## ADR-046: Offers domain — partner-owned lifecycle, controlled types, one redemption per user

> Amended by ADR-048: `offers.partner_id` becomes **nullable** (`NULL = NewHere`); offers are no
> longer *always* partner-owned. The ownership/capability/presentation split lives in ADR-048.

Decision: Partner **offers** (M7) follow the events conventions. An offer **always belongs to a
partner** (`partner_id` mandatory, unlike events which may be platform-owned); the tenant `city_id`
is **denormalized from the partner** (ADR-013) and never taken from the actor — so even a platform
admin must target a partner, and the offer inherits that partner's city. Ownership is enforced by
`offers._resolve_partner` (mirrors `events._check_partner`): partner users may only act on a partner
whose organization they belong to; admins are bound by `assert_same_city`. `offer_type` is a
**controlled vocabulary** (`local_promotion` | `partner_service` | `affiliate_link`,
02-functional-specs) and the status lifecycle is **`draft → published → archived`** (publishing
stamps `published_at`; an offer cannot be created `archived`). Members only ever see `published`
offers in their city. A redemption is **idempotent**: a `UNIQUE(offer_id, user_id)` constraint plus
upsert-on-conflict logic means re-redeeming returns the existing row (the optional 1-5 rating,
ADR-027, lives on that row). Typed error codes: `offer_not_found`, `invalid_offer_type` (status
reuses `invalid_status`).

Rationale:

- Reusing the events ownership/city pattern keeps RBAC uniform and avoids a second mental model.
  Denormalizing `city_id` keeps the schema RLS-ready (ADR-021) and every offer query city-scopable
  via `filter_by_city`.
- A controlled `offer_type` and a small status enum keep listings filterable and the UI predictable,
  matching the taxonomy discipline used elsewhere (ADR-019).
- One redemption per user matches the "mark as used" semantics (no POS, visual validation) and makes
  usage counts meaningful; the unique constraint makes idempotency a DB invariant, not just app code.

Consequences:

- New tables `offers`, `offer_redemptions`, `offer_broadcasts` (05-data-model); new module
  `app/services/offers.py` + `app/api/routes/offers.py`; partner surface gains `/partner/offers`.
- Broadcast (ADR-026) and ratings (ADR-027) build on these tables. Public (anonymous) offer browsing
  stays deferred (ADR-017); offers are a gated, members-only surface for now.
- Multilingual offer content (ADR-022) reuses `content_translations` keyed `entity_type='offer'`;
  translation-on-publish is wired later (the `source_locale` column is already carried).

## ADR-047: Post-event matching foundation — participants materialized at check-in, opt-in gated

Decision: Matching (ADR-024) is built incrementally. The first slice materializes the **participant
graph** and the **match list**, without intents/matches yet. When a registration is marked
`attended` (QR self check-in or organizer manual attendance), `matching.sync_participant_on_attendance`
upserts an `event_participants` row (the canonical per-occurrence identity unifying accounts and
anonymous holders, ADR-024); flipping back to `no_show` removes it. `is_matchable` carries the
registration's `match_opt_in`. The account `register` endpoint now accepts an optional
`match_opt_in` (default false) so members can opt in (and toggle it on a re-register); the public
iframe flow already collected it (ADR-017). `GET /occurrences/{id}/participants` returns the *other*
matchable participants, and **only to a caller who is themselves a matchable participant** of that
occurrence — you must have attended and opted in to see the room. Typed code `not_a_participant`
(403). Intents (`POST /match-intents`), the `matches`/`match_intents` tables, reciprocity and the
anonymous match-only magic link are the **next** slice.

Rationale:

- Tying participant creation to the `attended` transition (not registration) makes "matching is
  attendance-based" a data invariant, and reuses the two existing check-in paths with one helper.
- Gating the list view behind matchable participation keeps it private to opted-in attendees of the
  same occurrence — the minimal correct privacy rule before blocking/reporting exists.
- Carrying `match_opt_in` onto `event_participants.is_matchable` keeps the opt-in single-sourced on
  the registration while letting the matching queries stay simple and occurrence-local.

Consequences:

- New `app/services/matching.py`; `event_participants` is now populated (it existed but was inert).
  `register_account` gained a `match_opt_in` parameter; `RegisterRequest` body added.
- Next slices: `match_intents` + `matches` tables, reciprocal intent → match + localized notify
  (ADR-026 notification layer), event ratings on `event_participants` (ADR-027), anonymous
  match-only token (ADR-024). Browser/UI for the match list follows.

## ADR-048: NewHere first-party content — `NULL` owner + role-gated privileged options + computed `publisher`

Decision: NewHere can author its own events **and** offers, with special options, without being
modeled as a partner. Three concerns are kept **separate**:

1. **Ownership (data)** — `partner_id NULL = NewHere`, the convention already used by `events` and
   `promo_codes` (`owner_partner_id` null = NewHere). This **amends ADR-046**: `offers.partner_id`
   becomes **nullable** so a NewHere-owned offer is `partner_id NULL` (no fake partner row). City
   scoping is unchanged: a first-party row still carries its `city_id` (tenant, ADR-013).
2. **Capabilities (permission)** — "special options" are **gated by platform role** in FastAPI, not
   by ownership (ADR-014: roles → capabilities mapped in code, deny-by-default). Privileged fields
   (e.g. `is_featured`, broadened offer types, priority in reco, broadcast — already admin-only,
   ADR-026) live on the row but their **writeability** is guarded by a single helper
   (`assert_can_set_privileged`, super_admin/admin only); partner users cannot set them (rejected or
   stripped). New options later = a new role check, **no schema churn**.
3. **Presentation (view)** — read models for events/offers always return a computed **`publisher`**
   block `{ name, logo_url, website_url, is_first_party }`, resolved from the partner when
   `partner_id` is set, else from the **NewHere brand**. The frontend renders both cases identically,
   so a NewHere event/offer shows a name + logo exactly like a partner's. The NewHere brand is
   **config-driven at MVP** (name + a `logo_url` asset in MinIO); a small `brands` table
   (`id, name, logo_url, website_url, city_id?`) can replace the config later if the logo must be
   back-office-editable or per-city — a trivial migration that only changes where `publisher` reads.

Rejected alternative — a seeded **"NewHere" house partner** row. Its only real benefit (free
name/logo) is delivered by the `publisher` view instead, while it would: contradict the `NULL =
NewHere` convention (forcing `events`/`promo_codes` to migrate too, or living with two conventions);
create a singleton to babysit (non-deletable, special seed, "one per city?"); drag along
members/invitations/org-RBAC it doesn't need; and **still require role checks on top** (a
`partner_member` of the house partner must not gain platform powers). Heavier model, same RBAC.

Rationale:

- Separating *who owns it* (data), *who may do what* (role), and *how it looks* (view) is exactly
  the model already chosen (ADR-013 tenancy, ADR-014 code-mapped RBAC). "Options managed by role" is
  literally the RBAC layer; encoding it as content ownership would conflate two axes.
- `NULL = NewHere` keeps one ownership rule across events, offers and promo codes, and sidesteps the
  per-city question a house partner would raise.
- A `publisher` view-model is needed regardless of NewHere: partner events/offers don't expose a
  logo today either, so this normalizes branding for **all** publishers at once.

Consequences:

- Migration: `offers.partner_id` → nullable (amends ADR-046; `05-data-model` updated). `create_offer`
  allows a platform admin to omit `partner_id` (→ NewHere); partner users still must own their
  partner. Member listing/redemption are unchanged (offers stay city-scoped).
- New `publisher` block on event/offer read models (`06-api-contracts`), plus a frontend Publisher
  component. NewHere brand surfaced from config (`NEWHERE_BRAND_*` / a logo in MinIO) for MVP.
- New `assert_can_set_privileged` guard + a first privileged field (e.g. `is_featured`) to anchor the
  pattern; partner write paths reject privileged fields. Each privileged option ships with a story
  asserting a partner is denied and an admin is allowed.
  **Done:** `assert_can_set_privileged` (`core/authz.py`, staff-only → 403) guards `is_featured` on
  events & offers (create + update); featured rows sort first in the member listings and carry an
  « À la une » badge; the admin NewHere forms expose the toggle. Story `test_featured_journey`.
- `brands` table is explicitly deferred (config is enough until the logo must be editable/per-city).

## ADR-049: Anonymous match-only access — scoped magic-link token, separate ungated surface

Decision: Implement the anonymous matching access seam decided in ADR-024. After an occurrence, the
organizer/admin triggers `POST /occurrences/{id}/match-invites`: for each **anonymous, matchable**
participant (no `user_id`, `is_matchable=true`) lacking an active token, a `match_access_tokens` row
is issued (`secrets.token_urlsafe`, **30-day expiry**) and a magic link
(`{app_url}/match?token=…`) is emailed via the notification layer (dev_email → Mailpit). The link
opens a **separate, non-subscription-gated router** `routes/match_access.py` whose **only credential
is the token** (query param): `GET /match/access` returns the holder's participant + the
occurrence's other matchable participants; `POST /match/access/match-intents` records a typed intent.
The matching core was refactored to be **participant-based** (`create_intent_for_participant`,
`participants_for_token`, `_others_of`) so the token surface and the account surface share the exact
same reciprocity/match logic. Invalid/expired token → typed `invalid_match_token` (401). Issuing is
idempotent (an active token is not re-sent).

Rationale:

- Anonymous attendees must reach matching without an account or subscription (ADR-016 exception),
  but nothing else of the app/user data may leak — a dedicated, minimal, token-only router is the
  smallest safe surface (ADR-024's "tightly scoped, expiring" requirement).
- Sharing the participant-based core avoids duplicating the intent/reciprocity/notify logic between
  the account and anonymous paths.

Consequences:

- New table `match_access_tokens`; new module path `routes/match_access.py`; `checkin.py` gains the
  organizer trigger. The token is the auth — it must stay scoped and expiring (no escalation).
- **Anonymous match-notification is deferred** (open question in ADR-024): `_notify_match` still only
  emails account-linked sides; an anonymous matched attendee sees the match on revisiting their link.
  Proactive anonymous notify (email/WhatsApp) is future work.
- Ticket-sourced anonymous participants are not yet wired (`_participant_email` handles the
  `registration` source; `ticket` returns None) — to add with paid anonymous tickets.
- Frontend `/match?token=` landing page is future work; the backend surface is complete and
  story-covered.

## ADR-050: Post-event match prompt — organizer-triggered + idempotent internal sweep, unified accounts+anonymous

Decision: The post-event « you can match » **prompt** (step 1, distinct from the « you have a match »
notification of step 2) is sent by a single function `matching.send_match_prompts(occurrence_id)` to
**every matchable participant** of an occurrence not yet prompted: **accounts** via the notification
layer (`create_notification(type="match_prompt")` + `dispatch`, → app link), **anonymous** via a
scoped magic-link email (`match_access_tokens`, ADR-049). Idempotency is a DB invariant:
`event_participants.prompted_at` is stamped, so re-runs send nothing. Two triggers, same function:
- **Organizer** — `POST /occurrences/{id}/match-invites` (manage surface, ownership-enforced).
- **Auto** — `POST /internal/match-prompts/run` (`X-Internal-Key`) **sweeps** occurrences whose
  effective end (`coalesce(end_at, start_at)`) is older than `match_prompt_delay_hours` (default 12h
  → "the day after") within a recent window, calling `send_match_prompts` for each. The scheduler is
  a **deploy-time** cron / systemd timer (via Ansible, ADR-011) pinging that endpoint daily — **no
  in-process scheduler, no Redis** (ADR-028). **Sweep, not pre-scheduled jobs**: stateless, so a date
  change just changes the WHERE clause.

Step 2 (« you have a match ») is extended here to **anonymous**: `_notify_match` now emails an
anonymous matched participant directly (no `notifications` row — that table is user-keyed),
**email-only, FR** at MVP (the anonymous has no `locale`/prefs). This **resolves for the MVP** the
ADR-024 open question (channel=email, language=FR); WhatsApp/locale refinement stays future.

Rationale:

- A periodic idempotent sweep behind an internal endpoint is the lightest VPS-friendly mechanism that
  matches ADR-004 (cron/n8n schedules the trigger; FastAPI holds the logic) without standing up n8n
  (not deployed) or a job queue. Idempotency makes missed/duplicate runs harmless.
- One `send_match_prompts` for both triggers and both audiences avoids divergence; `prompted_at` is a
  cleaner dedup than per-channel checks.

Consequences:

- New column `event_participants.prompted_at`; new setting `match_prompt_delay_hours` /
  `match_prompt_window_days`; new endpoint `/internal/match-prompts/run`; the orga endpoint keeps its
  URL but now prompts accounts too. New `match_prompt` / `match` email templates (fr; `_default` fallback).
- The **cron/systemd wiring** is a deploy step (documented in `README.md`), not run in dev.
- WhatsApp `match_prompt` / `match` approved templates remain to author for prod (ADR-020); dev sends
  everything as email to Mailpit (ADR-040).

## ADR-051: Weekly recommendation digest — internal sweep pinged by a weekly cron

Decision: The proactive **recommendation push** (specs describe a notification flow but never its
frequency/trigger — same gap as ADR-050) is a **weekly email digest**, delivered by
`recommendations.send_weekly_recommendations(db, index)` behind `POST /internal/recommendations/send`
(`X-Internal-Key`, depends on the vector index like `/internal/embeddings/run`). It iterates eligible
users (`active`, has `city_id`, email opt-in), computes each one's **top event** via the existing
`recommend()` engine (Qdrant retrieval + cold-start), and sends it with `notify_recommendation`
(already localized via `users.locale`, ADR-022, and opt-in-aware). **Anti-spam by recency**: a user
who received an `event_recommendation` within `recommendation_min_interval_days` (default 6) is
skipped — no extra column, just a `notifications` recency query. The scheduler is a **deploy-time
weekly cron / systemd timer** (via Ansible, ADR-011) pinging the endpoint — **no in-process
scheduler, no Redis** (ADR-028).

Rationale:

- Mirrors the ADR-050 pattern (idempotent internal sweep + deploy-time cron), the lightest
  VPS-friendly mechanism consistent with ADR-004 (cron schedules the trigger; FastAPI holds logic).
- Reuses `recommend()` + `notify_recommendation()` wholesale, so the digest works end-to-end **now**
  in stub mode and its relevance improves with **zero digest changes** when the real BGE-M3 /
  BGE-reranker / Mistral land (ADR-028 `TODO(real)`).

Consequences:

- New setting `recommendation_min_interval_days`; new endpoint `/internal/recommendations/send`. No
  migration (recency derived from `notifications`). Channel is **email** at MVP — WhatsApp (approved
  `recommendation` template, ADR-020) and native push are post-MVP.
- The weekly **cron wiring** is a deploy step (documented in `README.md`), not run in dev.

## ADR-052: Serve embeddings/rerank via HuggingFace TEI containers; providers call them over HTTP

Decision: In real mode the ranking models run as **HuggingFace Text-Embeddings-Inference (TEI)**
containers (CPU), one per model, called over HTTP by the existing provider ports (ADR-028/004 — app
workers as services, no in-process model load in the API):
- `tei-embeddings` serves **BAAI/bge-m3** (dim **1024**) → `BGEEmbeddingProvider.embed()` posts to
  TEI `/embed` (`EMBEDDINGS_URL`).
- `tei-reranker` serves **BAAI/bge-reranker-base** → new **`RerankerProvider`** posts to TEI `/rerank`
  (`RERANKER_URL`); `recommend()` now reranks the Qdrant candidates against the query (cross-encoder),
  replacing the inline identity stub. Stub reranker = identity, so stub-mode behaviour is unchanged.
- **Mistral Small** (LLM: structure/translate/explain, never ranks alone) via the chat-completions
  API (`MISTRAL_*`); a typical example impl ships now but stays behind `INTEGRATIONS_MODE=real`
  (kept **stub by default** until a key is set). Self-hosting (vLLM/Ollama) = same code, different
  base URL.

The embedding **dimension is carried by the provider** (`provider.dim`: stub 384 / BGE 1024); the
Qdrant collection is created with it. Switching to real BGE-M3 therefore requires **recreating the
`events` collection at 1024 + re-embedding** (`/internal/embeddings/run`) — safe, Qdrant is a derived
index (ADR-006).

Rationale:

- TEI is the lightest way to serve BGE on CPU without bloating the FastAPI image with torch; it keeps
  the model lifecycle out of the request process and is swappable (Infinity/self-host) behind the
  same HTTP ports. The provider-port pattern means **no business-logic change** — only impls + config.
- Heavy by nature (model pulls ~Go), so the TEI services live in a docker-compose **`ml` profile**
  (`make up-ml`), not the default stack; dev stays stub unless explicitly switched.

Consequences:

- New `RerankerProvider` (`app/providers/reranker.py`); `provider.dim`; settings `EMBEDDINGS_URL` /
  `RERANKER_URL` / `MISTRAL_*`; compose `tei-embeddings` + `tei-reranker` (profile `ml`) + `make up-ml`.
- Real scraper structuring (Crawl4AI/Playwright + Mistral `structure()`) and i18n LLM translation are
  the **next consumers** of these seams (bloc C / M3b) — the LLM port will gain `structure()` then.
- Scraper Crawl4AI/Playwright + n8n orchestration remain TODO (separate increment).

## ADR-053: RGPD self-service — data export + account deletion as immediate anonymization

Decision: Two account-management endpoints (subscription-exempt, ADR-016), realizing the
long-standing ADR-015 promise that was never implemented:
- **`GET /account/export`** — returns a full JSON dump of everything the account owns (profile,
  category prefs, registrations, participations, subscriptions, orders, offer redemptions,
  notifications…). RGPD right of access.
- **`POST /account/delete`** — **immediate anonymization, not a hard delete**. The `users` row is
  **kept as a scrubbed tombstone** (`status='anonymized'`, `deleted_at` set; email/display_name/phone/
  avatar/bio scrubbed). It remains the **anonymized link target** for retained accounting records —
  which elegantly satisfies the non-null `subscriptions.user_id` FK without schema change.

Disposition per data class (in `app/services/account.py::anonymize_account`, idempotent):
- **Scrub** the tombstone + empty `user_profiles` (interests/spoken_languages).
- **Delete** personal non-accounting data: `notifications` (+ deliveries), `notification_preferences`,
  `user_category_preferences`, the user's `user_blocks`.
- **Anonymize & keep** attendance rows (`event_registrations`/`event_participants`/`event_tickets`
  holder_name/email) for capacity/history.
- **Retain as-is** (link = `user_id`→tombstone): `subscriptions`, `event_orders`/`event_tickets`
  amounts, `promo_code_redemptions`, `user_reports` (legitimate-interest moderation history).

Rationale: ADR-015 mandates anonymization with retained-but-anonymized payment/accounting records.
A scrubbed tombstone is the simplest correct realization — no FK gymnastics, login is already blocked
by the `status != 'active'` check in `get_current_user`, and accounting integrity is preserved.

Consequences:
- New `app/services/account.py` + `app/api/routes/account.py` (exempt router); error code
  `account_already_anonymized` (409) + FR message. No new tables; no migration.
- Frontend "Données & confidentialité" section on `/app` (export download + delete-with-confirm).
- Hard delete / crypto-shredding and a downloadable archive job are post-MVP; the dump is returned inline.

## ADR-054: LLM `structure()` seam — structure unstructured source items into normalized candidates

Decision: The LLM provider port gains a **`structure(raw_text) -> dict`** method (anticipated by
ADR-052/036) that extracts normalized event fields (title/description) from unstructured source text
— the missing piece for sources that can't pre-normalize (scraped HTML, bloc C). Behind the same
stub/real seam (ADR-028: the LLM structures/translates, never ranks):
- **Stub** is deterministic and offline: first non-empty line → `title`, the rest → `description`
  (enough to exercise the pipeline in tests without a model).
- **Mistral** (`MistralProvider.structure`) prompts for a strict JSON object and parses it defensively
  (bad JSON → `{}`), behind `ml_is_real`.

Wiring: `ingestion.structure_candidate(RawCandidate) -> NormalizedCandidate` runs `structure()` then
falls back to `raw_title` if it yields nothing (a candidate is never dropped here); a new
**`POST /internal/scraped-events/raw`** structures a batch of raw items and feeds the existing
`ingest_candidates` pipeline (dedup + review queue + translation-on-approve all unchanged).

Rationale: keeps ingestion source-agnostic (ADR-036) — pre-normalized sources still POST to
`/internal/scraped-events`; unstructured ones POST raw and the LLM normalizes. No business-logic
branch on source type downstream.

Consequences:
- `LLMProvider.structure` + stub/Mistral impls; `RawCandidate`/`IngestRawRequest` schemas; one new
  internal endpoint. No new model/migration.
- The real scraper adapter (Crawl4AI/Playwright, bloc C) is now a thin producer of raw text → this
  endpoint; it stays TODO (needs a browser + Mistral key) and is the only remaining ingestion gap.

## ADR-055: Admin back-office — read-only pilotage (KPI / payments / matching / members / audit)

Decision: A first admin **back-office** surface, intentionally **read-only** and **isolated** (one new
router `admin_backoffice.py` + three services + one schema module; the rest of the app changes by one
router-include line + an admin tab bar). All figures are computed **on the fly from Postgres**
(no separate analytics store — distinct from the product `track()` of ADR-038) and **city-scoped**
(super_admin = all cities; a scoped admin sees only their cities; platform-ops counters
— ingestion/moderation/notifications — are global). Seven `GET /admin/*` endpoints
(`require_roles("admin","super_admin")`):
- **Pilotage** — `/admin/dashboard` (KPI bundle: members/subs, ticket revenue, events/attendance,
  offers, matching, ingestion/moderation/notifications), `/admin/users` (members + email search),
  `/admin/audit-logs` (reads `admin_audit_logs`).
- **Payments** — `/admin/payments/summary`, `/admin/payments/events` (revenue per occurrence incl.
  refunds from cancellation), `/admin/payments/subscriptions` (per user, + plan×status counts).
- **Matching observability** — `/admin/matching/occurrences` (funnel participants→matchable→intents→
  matches per event), `/admin/matching/matches` (member↔member typed matches).

Rationale: gives operators real visibility (KPI, money, who-matched-whom, what-admins-did) without a
BI stack, and without touching business logic. Read-only keeps it safe to ship and trivial to revert.
Subscription **revenue** is reported as **active-sub counts** (not a € MRR) because plan prices live in
config stub — only ticket amounts (`event_orders.amount_cents`) are real money.

Consequences:
- New isolated files only; revert = delete them + the router-include + the admin tab. No new
  table/migration. `admin_audit_logs` (ADR-031) finally has a read surface.
- Admin **actions** (suspend a member, real Stripe refunds), time-series/graphs and CSV export are
  explicitly post-MVP — this is an observability amorce.

## ADR-056: Deployment v1 — containerize the app + Ansible to a single host; Multipass for local test

Decision (realizes ADR-010/011): the app is now **containerized** and deployed by **Ansible** to a
single Docker host.
- **`backend/Dockerfile`** (python:3.12-slim + uv; runs `alembic upgrade head` then uvicorn on boot —
  idempotent, single-instance MVP). **`infra/compose.prod.yml`** runs the stack (postgres + qdrant +
  backend) with config from an env file.
- **Build-on-host, no registry** at MVP: Ansible rsyncs the source to the host and `docker compose up
  -d --build` builds there. A registry (push/pull) is the natural next step once images stabilize.
- **Stub-first**: the first deploy runs `INTEGRATIONS_MODE=stub` so it validates the *pipeline*
  (provisioning → migration → boot → health) **before** the real integrations (Stripe/Brevo/Twilio)
  and the frontend/Traefik/TLS layer. De-risks: no external credentials needed to prove the deploy.
- **Local validation via Multipass**: an Ubuntu VM (`multipass launch`) is the throwaway target to make
  the playbooks idempotent before pointing them at a real EU VPS. KVM-backed, free, no cloud account.
- **Playbooks**: `infra/playbooks/{bootstrap,deploy}.yml`, `infra/inventory/`, `infra/ansible.cfg`.
  Secrets via `--extra-vars` (lab) → Ansible Vault (staging/prod, ADR-033); the prod env file is
  rendered on the host, never committed.

Rationale: the app was host-run in dev (uvicorn/pnpm), so containerizing was the real prerequisite —
no Dockerfiles existed. Ansible + compose matches the self-hosted/no-managed-cloud stance (ADR-039)
and keeps one repeatable path local→staging→prod. Packer/immutable images and Kamal/Coolify were
considered and deferred (premature for one VPS; would change ADR-011).

Consequences / still TODO:
- **Frontend container** (nginx + built SPA) + **Traefik host-routing** (api/auth subdomains via
  sslip.io locally, real domain + Let's Encrypt in prod) + **GoTrue/MinIO prod config** + CORS — the
  next deploy increment (the API routes share prefixes like `/admin`,`/partner`,`/match` with SPA
  routes, so a same-origin path split is out; subdomains are required).
- **Backups (M10)**: `backup.yml`/`restore.yml` (pg_dump + Qdrant snapshot + MinIO mirror + restore
  drill) come once the host is stable.
- A container registry, zero-downtime rollout, and monitoring (M9) are later.

### ADR-056 update — full stack on the host (front + Traefik + real auth/storage)

The deploy is now the **full app**, validated end-to-end on the Multipass VM (browser-usable):
- **`frontend/Dockerfile`** (node 20 + pnpm 9 → `react-router build` static → nginx). VITE_* baked at
  build per env (api/auth base URLs as build args).
- **Traefik** routes by Host to subdomains: `${DOMAIN}` → frontend, `api.` → backend, `auth.` → GoTrue,
  `s3.` → MinIO, `mail.` → Mailpit. Locally `DOMAIN=<vm-ip>.sslip.io` over HTTP.
- **Real auth (GoTrue) + storage (MinIO)** alongside stub payments/notifications/ML (per-domain modes,
  ADR-039). Verified: GoTrue signup → real JWT → `/auth/sync` provisions `public.users` → `/me` OK.
- **Traefik uses the file provider, not the docker provider**: recent Docker Engine (min API ≥ 1.40)
  rejects Traefik's docker client (it negotiates down to 1.24 and is refused). The file provider
  (`infra/traefik-dynamic.yml`, rendered by Ansible) targets services by compose DNS name — no socket
  mount needed (also more secure). This was the one real snag; documented so prod doesn't re-hit it.
- **TLS** stays off locally (sslip.io + private IP can't get Let's Encrypt). Prod toggle: add a
  `websecure` :443 entrypoint + an ACME certresolver in the Traefik command and `tls.certResolver` on
  the routers, with a real public domain. Not wired here (unverifiable locally).

Still TODO: backups (M10), real SMTP/Stripe/Twilio (make-real), a registry + zero-downtime, monitoring.

## ADR-057: Single-active-city tenancy seam — config-resolved active city, hidden from UI, auto-assignment

Decision (realizes ADR-013 "city is the tenant" for a single-city launch): the active city is
resolved **server-side through one seam**, hidden from the UI, and everything auto-assigns to it.
- **The seam** — `app/core/tenancy.py`: `resolve_current_city(db)` (callable directly, e.g. from
  provisioning which has a `Session` but no `Request`) and `get_current_city()` (FastAPI dependency
  for routes). Resolution **today** = config `ACTIVE_CITY_SLUG` (fallback: the only `is_active` city,
  for dev/test). **Later** = the request host (a future `cities.domain` column) — one domain per city.
  Swapping to host-based touches only this function; callers are unchanged.
- **Auto-assignment**: `provision_user` (`/auth/sync`) sets `users.city_id` to the active city (no more
  NULL, + self-heal of pre-existing NULL rows). `EventCreate.city_id` / `PartnerCreate.city_id` are now
  **optional** and default to the active city server-side when omitted; a **partner event derives its
  city from the partner** (removed the `city_mismatch` foot-gun on create). Offer creation unchanged.
- **UI hidden**: all city selectors removed — event/offer/partner forms keep their optional `cities`
  prop but it's no longer passed; the "Définir ma ville (Montpellier)" demo button and the admin
  members city column are gone. `GET /admin/cities` + `useAdminCities` are **kept but unused** (the seam
  for the deferred admin multi-city switcher).
- **Retention**: every `city_id` column stays (RLS-ready, ADR-013/021). Future RLS = `city_id =
  <current> OR …`. No column dropped.

Rationale: the tenant today is derived from `user.city_id`, but the target model is the **domain**.
This seam is the cheapest path to a clean single-tenant launch that's a no-restructure swap away from
per-domain multi-tenancy, without exposing a city concept the user never needs at launch.

**Alternative rejected — city in the JWT** (to "skip a DB lookup"): (1) saves nothing for
`user.city_id`, already loaded with the `User` row every request (`deps.py`); (2) wrong source for the
*active* city, which must follow the **host** (anonymous/public-iframe requests carry no JWT); (3) would
couple FastAPI↔GoTrue via `app_metadata`, breaking schema ownership (ADR-039); (4) token staleness /
invalidation. If the active-city lookup ever shows up in profiling, cache it in-process by host/slug —
never the token.

Deferred (recorded, not built):
- **Cross-city / global offers**: an offer visible in **all** present and future cities, created by a
  special capability (NewHere admin, or a "national" partner role). Agreed representation = an
  `is_global: bool` flag on offers (`city_id` stays = the origin city → preserves the tenant invariant;
  listing = `city_id ∈ allowed OR is_global`; future cities inherit automatically). NOT the
  back-office broadcast (ADR-026), which is notification fan-out, not a visibility scope.
- **Admin multi-city switching**: a selectable active city for staff once a 2nd city launches.

## ADR-058: Stripe wired offline behind the seam; VAT via manual Tax Rates (not Stripe Tax)

Decision (realizes ADR-008/016/025): write **all** the real Stripe code behind the existing
`PaymentProvider` seam — checkout sessions, the signed webhook, coupon mirroring, customer capture —
fully testable offline by mocking the `stripe` SDK, so going live is only a matter of credentials.

- **Per-domain mode** `PAYMENT_MODE` (`payment_is_real`, like `AUTH_MODE`/`ML_MODE`, ADR-039) selects
  `StripePaymentProvider` vs the stub; the dev simulator `/dev/stripe/complete` is disabled in real
  mode. Stub stays the default.
- **Checkout (hosted)**: subscriptions use a static Stripe **Price id** (`mode='subscription'`);
  event tickets use **dynamic `price_data.unit_amount`** (the amount computed by `pricing.py`,
  `mode='payment'`) — no pre-created Price per event. `client_reference_id` carries our
  subscription/order id for webhook correlation; `success_url`/`cancel_url` from `app_url`.
- **Webhook** `/webhooks/stripe`: `construct_event` verifies the signature (`STRIPE_WEBHOOK_SECRET`);
  idempotency via the unique `stripe_event_id` on `payment_events`/`subscription_events`;
  `checkout.session.completed` **reuses** `complete_subscription()` / `complete_order()` (the same
  functions the stub dev-webhook calls) and captures `stripe_customer_id`. Renewal/cancellation
  events deferred.
- **VAT = manual Stripe Tax Rates** (`STRIPE_TAX_RATE_ID`), attached to line items — **explicitly NOT
  Stripe Tax** (per-transaction surcharge). Rates are **inclusive (TTC)**: our `amount_cents` and the
  subscription Price are TTC, Stripe back-computes the VAT share for display/reporting/invoices — **no
  change to the pricing math**, no HT/TTC engine, no custom invoicing. A reduced rate (e.g. cultural
  events 5.5%) is an easy extension via a per-product tax-rate selection (deferred).

Rationale: the seam + reuse of `complete_*` mean almost no net-new state logic; mocking the SDK proves
the real paths without an account; manual Tax Rates give compliant EU VAT display without Stripe Tax's
cost. Test-mode keys (free, immediate, no business verification) enable real end-to-end later.

Consequences / deferred:
- Frontend must redirect to the hosted `checkout_url` (instead of calling `/dev/stripe/complete`) in
  real mode — small change gated on the API, not done in this backend pass.
- Subscription **renewals**, `used_count`↔Stripe reconciliation, per-product reduced VAT, and the
  admin promo UI are deferred. **Cancellation is now done — see ADR-059** (supersedes the
  "cancellation deferred" note here).

## ADR-059: Subscription cancellation at period end (no refund)

Decision (realizes ADR-016, extends ADR-058): a member can cancel their subscription; cancellation
is **at period end** — access continues until the already-paid `current_period_end`, then the
subscription is not renewed. **No refund, no proration** (simplest, fair for both monthly and the
6-month plan; chosen by the product owner over immediate-cut or prorated-refund).

- **Data**: `subscriptions` gains `cancel_at_period_end bool` (default false) and `canceled_at
  timestamp nullable`. Status gains a terminal value `'canceled'` (so: `incomplete | active |
  canceled`). During the cancel-at-period-end window the row stays `status='active'` with
  `cancel_at_period_end=true`; the gate (`has_active_subscription`) already lapses purely on
  `current_period_end`, so no gate change is needed.
- **API** (account surface, gate-exempt): `POST /account/cancel-subscription` (idempotent;
  `no_active_subscription` 409 when nothing to cancel) and `GET /account/subscription` (status view
  for the account screen: plan, period end, cancellation state, `is_active`).
- **Seam**: `PaymentProvider.cancel_subscription(stripe_subscription_id, at_period_end=True)` — stub
  is a no-op; `StripePaymentProvider` calls `Subscription.modify(..., cancel_at_period_end=True)`.
- **Webhook**: `customer.subscription.deleted` (fired by Stripe when the paid period actually closes)
  flips the row to `status='canceled'` via `mark_subscription_ended`, idempotent on the existing
  `subscription_events.stripe_event_id`. Renewal events stay deferred.

Rationale: reuses the existing gate semantics (lapse on `current_period_end`) so cancellation adds
almost no new state logic; mirrors ADR-058's "real path testable offline by mocking the SDK".
Reactivation/resume and a cancellation-reason survey are deferred.

## ADR-060: Shared back↔front types via OpenAPI codegen (openapi-typescript), not a rewrite

Decision: get type-safe sharing of API shapes between FastAPI and the React/TS SPA by **generating**
TypeScript types from FastAPI's auto-emitted OpenAPI, with `openapi-typescript`. The **Pydantic
schemas stay the single source of truth**; the frontend consumes generated types. Explicitly
**rejected**: rewriting the backend to NestJS+Prisma to unify the language — overkill for this need,
and it would overturn ADR-003 (FastAPI is the business core + only DB client), ADR-004 (workers run in
FastAPI), ADR-021 (Alembic owns `public`); it would also *split* today's single runtime into a Node
app + a separate Python ML service.

- **Tooling**: `openapi-typescript` (types only, zero runtime) — keeps the TanStack Query hooks +
  `apiFetch` + typed `ApiError` (ADR-044/045) untouched. Chosen over `orval` (which generates hooks
  and would duplicate the hand-written `src/lib/queries/` layer) and over `openapi-fetch` (a second
  call style next to `apiFetch`).
- **Pipeline**: `make openapi` dumps `backend/openapi.json` via `app.openapi()` (no server/DB —
  importing the app doesn't connect to Postgres); `pnpm gen:api` → `frontend/src/lib/api-types.ts`;
  `make types` chains both. A short alias `src/lib/api-schemas.ts` exposes `Schemas["XResponse"]`.
- **Both artifacts are committed** (`openapi.json`, `api-types.ts`): baseline for the drift guard,
  builds the front without Python, surfaces contract changes in PR diffs.
- **Drift guard in `scripts/ci.sh`**: regenerate + `git diff --exit-code` → a changed contract without
  regenerated types fails CI. "Using" the types is then enforced by the existing `tsc` (`pnpm
  typecheck`): a renamed/removed field lights up every stale front usage.
- **Scope**: ~30 hand-written response interfaces in `src/lib/queries/*.ts` replaced by generated
  aliases. Request-body inputs (e.g. `OfferCreate` carries server-defaulted `source_locale`/
  `is_featured`) and front-only composites (`PublicRegisterInput`, `UploadImageInput`) stay
  hand-written. `Me.locale` is narrowed to the app `Locale` union over the generated `string`.

Rationale: ~2-4 days, zero backend rewrite, fully reversible, no founding ADR touched — delivers ~95%
of the type-safety benefit a rewrite would, for ~10-15× less cost. Deferred: typing request bodies and
error envelopes, and an optional `openapi-fetch` path-typed client.

## ADR-061: Browser E2E as a Markdown-driven Playwright "journey" layer (amends ADR-042)

Decision (amends ADR-042): introduce **Playwright browser E2E** as the UI-level proof layer ADR-042
already anticipated ("a happy-path smoke when the UI stabilizes, never per feature"). Scope: a curated
set of **key journeys** (incl. cross-user, e.g. post-event matching), **not per-feature** — it
**supplements, never replaces** the API `@pytest.mark.story` tests (which remain the primary guarantee).

- **Markdown-driven authoring**: each scenario is a business brief in `frontend/e2e/scenarios/<role>-<goal>.md`
  (title, linked `08-acceptance-tests.md` criterion, actors, preconditions/seed, numbered business steps,
  expected outcomes — prose, no CSS). The **LLM generates** the `frontend/e2e/tests/<role>-<goal>.spec.ts`
  from it (LLM as the "step compiler"; no Gherkin/BDD runner). The committed `.spec.ts` is the **runtime
  truth** (versioned, run in CI); the `.md` is the brief + the client-facing proof artifact. The `.md` is
  NOT executed, so fidelity rests on review + a liaison header in the `.ts` (links the `.md` + criterion);
  regenerate the `.ts` intentionally, not every run.
- **Testability convention** (`frontend/e2e/CONVENTIONS.md`): stable `data-testid` (`domaine-element`) on
  key interactive elements, centralized in `frontend/e2e/selectors.ts`, applied **during** the
  design-system work so the `.md` stays business-level and durable; the rest via `getByRole`/`getByLabel`
  (shadcn = good ARIA). This is the one thing that must be honoured as UIs are built.
- **Harness**: `frontend/e2e/` (Playwright). Auth via the **real GoTrue** dev path (auto-confirm) so tests
  exercise the true auth flow; cross-user = one browser context per actor. Heavy setup (users/roles, event,
  occurrence, check-in) runs **via the API/seed helper**, not UI clicks; only the asserted journey is UI.
- **CI**: a **separate** E2E job (full stack via `make up-full` + seed; manual/nightly at first, not
  gating the fast unit/integration CI), uploading the **HTML report + traces** as artifacts.
- **Proof package**: `08-acceptance-tests.md` (the ~60 criteria) ↔ `make stories-spec` (readable, green
  API specs) ↔ the Playwright HTML report/videos, tied by `frontend/e2e/TRACEABILITY.md`.

Rationale: the LLM removes the need for Gherkin's rigid grammar while keeping a human/client-readable
spec; the API stories already prove the logic, so E2E only needs to prove UI wiring + give a demonstrable
artifact — hence curated journeys, not per-feature. Deferred: the journey suites themselves are written as
the UIs stabilize (one `.md` + `.ts` each); a stub-mode `POST /dev/seed` endpoint may be added to make the
role-gated/cross-user seed a single call.

## ADR-062: Frontend architecture — nested routing per surface + a shared responsive AppShell

Decision: replace the three monolithic surface components (`routes/app.tsx`, `partner.tsx`,
`admin.tsx` — each an all-in-one with an inlined header and, for admin, six `useState` tabs) with a
**DS-independent structure** that scales to dozens of screens, is **mobile-first**, and absorbs the
incoming design system at a single point. Stays within ADR-037 (one role-gated app, lazy per
audience), ADR-044 (thin routes, server-state via Query hooks), ADR-032 (Tailwind + CSS-variable
tokens), ADR-003 (no business logic client-side).

- **Nested routing per surface**: each splat (`app/*`, `partner/*`, `admin/*`) becomes a **layout
  route + thin child routes** (one screen = one module). The subscription gate (402, ADR-016) lives
  in `app/layout.tsx`. Admin's tabs + the `gestion` block become real routes.
- **Shared `AppShell`** (`components/shell/app-shell.tsx`): sticky header (title + `AccountMenu`) +
  a per-surface nav slot + the content container. Props `surface`/`title`/`nav: NavItem[]`. Keeps
  `data-testid="app-root"` and the `NewHere` heading (E2E depends on them, ADR-061).
- **`AccountMenu`** (`components/shell/account-menu.tsx`): centralizes what was inlined 3× — email,
  `LanguageSwitcher`, role-gated cross-surface links, sign-out (`data-testid="sign-out"`). The parent
  owns locale persistence via `onLocaleChange` (keeps the mutation out of the shared component).
- **Mobile-first nav metaphor, by surface** (pivot on `md`/`lg`): end-user → **bottom tab bar**
  (mobile) / top nav (`md+`); partner & admin → **collapsible sidebar** (`lg+`) / slide-in drawer
  (mobile). `components/shell/nav-config.ts` is the single source of truth — adding a screen = adding
  a `NavItem`.
- **`<ResponsiveTable>`** (`components/ui/responsive-table.tsx`): a real `<table>` on `md+`, the same
  rows as stacked labelled cards below — built once, reused across the backoffice.
- **Single DS mapping point**: the `:root`/`.dark` token block in `src/app.css` (ADR-032). Tailwind
  `container` is centered + padded; default breakpoints kept (`md` = phone↔tablet, `lg` = sidebar).
  **No DS value in JSX** — semantic token classes only.
- **shadcn primitives** (`card · input · select · dialog · sheet · tabs · dropdown-menu · badge ·
  avatar · skeleton · sonner · table · tooltip · separator`) are added via the shadcn/ui skill,
  respecting `components.json`. **Forms stay uncontrolled (FormData)** — shadcn inputs styling-only,
  no `Form`/react-hook-form (protects the mutation wiring, hence the subscribe E2E).

Sequencing (preserves the E2E + the gate): **Phase A** — DS-independent scaffolding (this shell,
navs, `nav-config`, container/breakpoints, `<ResponsiveTable>`, `data-testid`s); the app keeps working
on the current tokens. **Phase B** — monolith → nested, surface by surface (admin → partner →
end-user last), `typecheck` + the two Playwright specs green between each move. **Phase C** — DS skin
(swap the `app.css` token block + restyle screen-by-screen; purely visual). No backend change.

Rationale: decoupling structure (now) from skin (when the DS lands) de-risks both — the shell, navs
and routing land and stay E2E-green without waiting on the design system, and the DS arrival becomes a
token swap + per-screen polish rather than a rewrite. Rejected: doing structure + DS in one pass
(more visually coherent but blocks all progress until the DS is in hand).

## ADR-063: Visual design language — "Boulevard" direction (palette, typography, tokens)

Decision: adopt a first concrete **visual design language** from the client-provided mockup
(`new-kid/new here app/src/{shared.jsx,direction-a.jsx}`, direction "Boulevard": editorial/magazine,
cream paper + rose, display serif). This is the design system ADR-032 anticipated — so it lands as a
**token + typography remap at the single mapping point** (`frontend/src/app.css`, ADR-062), **not** a
rewrite. Scope of this pass (agreed with the product owner): **foundations only** — tokens, fonts, shell
alignment; **no per-screen re-skin** (that happens screen-by-screen later, after the Phase B nested
routing). And **visual inspiration only**: the brain/ADRs stay the source of truth.

- **Palette** (mapped to the `:root`/`.dark` HSL tokens): paper cream `#FAF6EF` (`--background`), warm
  near-black ink `#1D1A14` (`--foreground`, and `--primary` — primary buttons are ink), dim `#6B6455`
  (`--muted-foreground`), lines `#E6DFD2` (`--border`/`--input`), chip cream `#F3ECDE`
  (`--secondary`/`--accent`), white panels (`--card`/`--popover`). **Brand** tokens beyond the shadcn set:
  `--brand` rose `#FC8F8E` (+ `--brand-strong` salmon `#FD7877` for gradients, `--brand-ink` `#B4403F`
  for links/accents on cream), `--accent-blue` navy `#2A67B9` (+ `-ink`), `--success` `#35A55D`,
  `--rating` `#E2B100`. `--ring` = rose; `--destructive` = rose-ink red; `--radius` bumped to `0.875rem`.
  `.dark` is a coherent warm-charcoal derivation (light cream stays the canonical brand surface).
- **Typography**: display **Instrument Serif** (`font-serif`, big headings, occasional rose italic accent),
  body **DM Sans** (`font-sans`, default), labels/kickers/dates **JetBrains Mono** (`font-mono`, uppercase,
  tracked). Fonts are **self-hosted via `@fontsource`** (imported in `root.tsx`) — **never the Google
  Fonts CDN** (GDPR / no third-party request, consistent with ADR-015 + 03-non-functional).
- **Form language** (conventions, applied during the later re-skin, not now): mono eyebrow + large serif
  title; large radii + soft shadows; the `--brand → --brand-strong` gradient is reserved for brand moments
  (e.g. the subscription-gate card, featured content). No hardcoded color literals — semantic token
  classes only (ADR-032).

**Explicitly NOT adopted** from the mockup (inspiration only — they conflict with founding decisions or
MVP scope); kept here so the divergence is on record:
- Free/Plus/Premium €0–4.99–14.99 tiers — conflicts with **ADR-016** (no free tier/trial; monthly or
  6-month only).
- "Lou" AI concierge + chat tab — out of MVP scope, no ADR.
- "Friends" accept/dismiss friend-requests — conflicts with **ADR-024** (post-event reciprocal *typed*
  matching replaced friend requests).
- "Services & places" rated directory — different concept from our redeemable partner **offers**.
- en/fr only — we keep fr/en/es (**ADR-022**).
The end-user bottom-tab IA therefore stays domain-aligned (Découvrir / Inscriptions / Rencontres / Offres
/ Profil — already in `nav-config.ts`, ADR-062); the mockup's center FAB (a Lou shortcut) is dropped.

Rationale: gives NewHere a real brand identity immediately, at the one mapping point, with zero route /
query / FormData / E2E-contract change — fully additive and reversible. Amends ADR-032 (the anticipated
DS now has a first cut). Deferred: per-screen re-skin (Phase C), logo integration, an `Eyebrow`/`PageHeader`
helper, and the shadcn primitives (ADR-062 Phase A.2).

## ADR-064: Offset pagination for admin list endpoints (`Page` envelope)

Decision: admin/back-office list endpoints that can grow unbounded paginate with a simple
**offset + limit + total** envelope, returned as a typed schema (e.g. `EventPage { items, total,
limit, offset }`). The first such endpoint is `GET /admin/events` (`first_party`/`status` filters,
`limit` 1–100 default 20, `offset` ≥ 0), city-scoped and staff-only.

- **Why a dedicated admin endpoint** (not changing `GET /events`): the member list `GET /events`
  returns a bare `list[EventSummary]` consumed across the app; switching it to an envelope would be a
  breaking contract change. A separate `GET /admin/events` keeps the member contract intact and lets
  the back-office filter to first-party content server-side — fixing a latent bug where the old admin
  hook fetched `/events` (default `limit=20`, all publishers) and filtered first-party client-side,
  hiding first-party events beyond the first 20.
- **Offset over cursor at this scale**: admin content volumes are small; offset/limit gives numbered
  pages and a `total` for "page X of Y" with trivial SQL (`count()` over the filtered subquery +
  `.limit().offset()`). Cursor/keyset is deferred to lists that actually need it.
- **Typed, not header-based**: the envelope is a Pydantic `response_model`, so `total` flows through
  OpenAPI → generated TS types (ADR-060); `apiFetch` returns parsed JSON only (no header access).
- **Pattern to reuse**: future admin lists follow the same `*Page { items, total, limit, offset }`
  shape and `limit`/`offset` query params.

Rationale: smallest correct step that gives real server pagination + a first-party filter without
touching the shared member contract. Deferred: cursor pagination, a generic `Page[T]` generic.

## ADR-031 update — editing an event's occurrences (add / remove-if-empty)

Amends ADR-031 (events = definition + occurrences). `PATCH /events/{id}` now accepts an
`occurrences` list (`EventUpdate.occurrences: list[OccurrenceEdit]`) to add/remove dates on an
existing event, **reconciled by id**:

- An item with an `id` keeps that occurrence (times are not edited via this path — remove + re-add
  to move a date); an `id`-less item with a `start_at` adds a new occurrence; an existing occurrence
  omitted from the list is removed.
- **Removal is allowed only when the occurrence has no registered participants.** Removing a date
  with participants returns **409 `occurrence_has_participants`** — the organizer must use the
  dedicated **cancel-occurrence** flow (refunds + notifications, ADR-031), so that participant-facing
  action keeps its single, safe entry point rather than being duplicated inside a generic edit.
- An event must keep **≥ 1 occurrence** (empty list → 422 `event_requires_occurrence`).
- `OccurrenceResponse.participant_count` is added so the edit UI can disable removal of
  participant-bearing dates up front (the server still enforces the 409).

Frontend: the admin EventForm (edit mode) lists existing occurrences with a remove control
(hidden/disabled when `participant_count > 0`) plus an "add a date" control; it sends the desired
set (kept ids + new dates). Out of scope: editing an occurrence's time in place, capacity per
occurrence via this path.

## ADR-065: Address autocomplete via Photon (OpenStreetMap), proxied server-side

Decision: events carry a free-text `venue_name` + `address` (already in the model); the back-office
form gets **address autocomplete** powered by **Photon (OpenStreetMap)** — free, **no API key** — and
a member-facing **"open in Google Maps"** deep link built from the address text (no key either).

- **Photon over Nominatim**: Photon is built for type-ahead (fast partial-match), CORS-friendly, and
  has no hard 1 req/s rule; Nominatim is search/geocoding-oriented with a stricter usage policy. Both
  are OSM. **Google Places rejected**: API key + billing + loading Google JS in the browser (GDPR).
- **Proxied server-side** (`GET /geocode?q=&limit=`, editor-only): the browser never calls the third
  party, so no user IP/query leaks to komoot — consistent with our GDPR posture (self-hosted fonts, no
  Google CDN). It also lets us swap to a **self-hosted Photon** by changing `geocoding_url`, add
  caching/rate-limit, and keep the frontend independent of Photon's GeoJSON shape (normalized to
  `GeocodeResult{label,lat,lon}`).
- **Provider seam + stub** (like ML/payments, ADR-052/058): `geocoding_mode` gates Stub (deterministic,
  offline — keeps tests/CI hermetic, no network) vs `PhotonGeocodingProvider`. Default stub.
- **Scope now**: autocomplete fills the `address` text (biased to the active city); `lat`/`lon` are
  returned and stored only on create (EventCreate already has them; EventUpdate does not — coordinates
  aren't editable yet). The Maps link uses the address text, so it works without coordinates.
- **OSM attribution**: data © OpenStreetMap contributors — surface the attribution where suggestions
  are shown. Send a descriptive `User-Agent` (OSM policy).

Rationale: zero-key, zero-cost, GDPR-clean autocomplete that reuses the existing venue/address fields;
reversible (flip `geocoding_mode` back to stub, or self-host Photon). Deferred: self-hosted Photon
instance, caching, editable coordinates (add lat/lon to EventUpdate), a precise map pin/embed.

## ADR-052 update — `LLM_MODE` (real Mistral independent of embeddings) + `categorize()` seam

Amends ADR-052 (ML serving) and ADR-054 (LLM `structure()` seam). Two refinements driven by the
first real ingestion source (Opendatasoft, ADR-036):

- **`LLM_MODE` split.** `ml_mode` coupled embeddings + reranker + LLM. A new per-domain `LLM_MODE`
  (`""`|`stub`|`real`) gates the **LLM only**: `llm_is_real = (llm_mode or ml_mode or
  integrations_mode) == real`. Embeddings/reranker stay on `ml_is_real`. So dev can run **real
  Mistral** (extraction/categorization/translation) with **stub embeddings** — no TEI containers,
  no GPU. `get_llm_provider()` now gates on `llm_is_real` (real Mistral still works under
  `ML_MODE=real` for back-compat).
- **`categorize()` seam.** `LLMProvider.categorize(text, allowed_slugs) -> list[str]` maps an event
  to the **controlled taxonomy** (ADR-019): the model must return slugs **verbatim from the allowed
  list** (validated server-side; capped at 3, deduped). Stub = deterministic word-boundary match
  (offline/tests); Mistral = strict-JSON prompt. The ingestion runner fills `category_slugs` via
  this seam when the adapter didn't provide categories.
- **Dedup is best-effort vs Qdrant (ADR-006).** `_dedup` wraps the embedding/Qdrant lookup in a
  try/except — if Qdrant is unavailable it logs and falls back to the exact-title match rather than
  failing the run (Qdrant is a derived, rebuildable index).
- **`run_source(source_id)` + `POST /internal/sources/{id}/run`** (ADR-036): load a `sources` row →
  `adapter.fetch(config)` → categorize → `ingest_candidates` (dedup + review queue). n8n calls this
  on schedule later. Keys: `MISTRAL_API_KEY` in `backend/.env` (gitignored) for dev (staging key),
  prod via Ansible Vault (ADR-033) — never committed.

Rationale: lets the real LLM be exercised cheaply in dev (no heavy ML stack) and completes the
ingestion loop (source → categorized candidates → admin queue) on a real source. Deferred: n8n/cron
scheduling, semantic dedup in dev (needs real BGE).

## ADR-066: Ticket purchase confirmation email + front redirect to hosted Checkout in real mode

Decision (realizes the two `TODO(real)` items left by ADR-058 once real test-mode Stripe keys were
wired): paid-ticket buyers receive a **confirmation email**, and the SPA **redirects to the hosted
Stripe Checkout** when payments run in real mode.

- **Confirmation email** (was missing — `complete_order()` notified nothing). A single helper
  `notifications.notify_ticket_confirmation(...)` is called once, on first completion, inside
  `services/tickets.py::complete_order` — so it fires for **both** triggers that reuse `complete_order`
  (the stub `/dev/stripe/complete` and the real signed `/webhooks/stripe`), and never twice (the
  idempotent dedup branch returns earlier on replay). It is **best-effort**: a delivery failure is
  caught + logged and never fails the webhook (Stripe would otherwise retry the whole event).
  - **Member** (`order.user_id` set): the standard layer — `create_notification(type=
    "ticket_confirmation", channel="email")` + `dispatch()` — so it's localized to `users.locale`
    (fr/en/es) and respects notification opt-ins (ADR-020/022).
  - **Anonymous** (public iframe, `user_id` null): a **direct FR email** via
    `get_notification_provider().send(...)`, mirroring the anonymous match path (ADR-050) — no
    `notifications` row (that table is user-keyed). FR-only at MVP (the anonymous buyer has no locale).
  - Templates: MJML `ticket_confirmation.{fr,en,es}.mjml` (ADR-040), variables `event_title`,
    `event_date`, `amount`, `qr_code` (the ticket code), `app_url`.
- **Front redirect** (completes ADR-058's deferred note): a shared `lib/queries/checkout.ts::
  completeOrRedirect(checkout, {kind,id})` used by the 3 checkout mutations (subscription, member
  ticket, public ticket). **Mode is detected from the returned `checkout_url`**, no new backend flag:
  a stub URL (`https://stub.checkout.local…`, or absent) → keep completing locally via
  `/dev/stripe/complete`; otherwise → `window.location.assign(checkout_url)` (the hosted Stripe
  Checkout), and the signed webhook completes the order/subscription. `CheckoutResponse` already
  carries `checkout_url` (ADR-060), so no `make types` / contract change.

Rationale: both pieces are small, additive, and reuse existing seams — the notification layer
(ADR-007/020/040) and the typed `CheckoutResponse`. URL-based mode detection avoids leaking a
server flag to the client. Confirmation email coverage of members + anonymous matches the
participant-first model (ADR-024): a paid admission exists for both, both should be confirmed.

Consequences / deferred:
- Story `tests/stories/test_paid_event_purchase_journey.py` (mock the Stripe SDK, ADR-058): admin
  sells a paid event → member pays via webhook (asserts paid participant + `ticket_confirmation`
  notification/delivery) → anonymous public buyer (asserts the direct email send, no notifications
  row).
- The confirmation email is **not** localized for anonymous buyers (FR only) and has no ICS
  attachment / branded Boulevard skin yet (templates mirror the existing generic style). WhatsApp
  confirmation (approved template) and a Boulevard re-skin of the email templates are deferred.
- Subscription **renewal** confirmation stays out of scope (renewal events still deferred, ADR-058).

**Subscription Prices (ADR-058 follow-up).** Real subscription checkout needs static Stripe Price
ids (`STRIPE_PRICE_MONTHLY/SEMIANNUAL`). They are created by an **idempotent command** behind the
payment seam — `PaymentProvider.ensure_prices(product_name, specs)` (stub → deterministic fake ids,
offline; Stripe → find-by-`lookup_key`-or-create under one shared Product) — run via
`make stripe-prices` (`python -m app.cli.setup_stripe`), which prints the ids to paste into
`backend/.env`. The plan catalog lives in `services/subscriptions.py` (`SUBSCRIPTION_PLANS`): amounts
are **TTC** (VAT stays a manual Tax Rate at checkout, ADR-058) — monthly **9,99 €** (`999`), 6-month
**47,95 €** (`4795` = monthly × 6 − 20 %), interval month × 1 / × 6. **Not in the DB seed**
(`app.db.seed` must stay offline/stub; Stripe Prices are account objects, not DB rows). Deferred:
auto-creating the Tax Rate, and writing the ids back to `.env` automatically.

## ADR-067: Event "show" pages (member + admin) — frontend over existing endpoints

Decision: add two event detail ("show") pages, reached by clickable links, **without new backend
endpoints** — every datum already exists. Member: `GET /events/{slug}` (EventDetail + per-occurrence
`seats_remaining`/`is_sold_out`/`participant_count`) cross-referenced with `GET /me/registrations` for
"am I registered". Admin: the same `GET /events/{slug}` (staff → all occurrences incl. past) +
`GET /admin/payments/events` (revenue/occurrence) + `GET /occurrences/{id}/manage` (attendees).

- **Member** `/app/events/:slug` (`routes/app/event-detail.tsx`): event header (cover, description,
  venue + Maps link, publisher, price) + a row per upcoming occurrence with **per-date** actions —
  register (free) / buy (paid) / cancel + a per-date matching opt-in (ADR-024). This also delivers
  **occurrence selection**: new occurrence-keyed hooks `useRegisterToOccurrence`/`useBuyOccurrenceTicket`
  act on the chosen date instead of defaulting to the first upcoming one (the card quick-buttons keep
  the first-occurrence shortcut). The card title links here.
- **Admin** `/admin/events/:slug` (`routes/admin/event-detail.tsx`): event header + aggregate stats
  (dates, total registered, net revenue) + an occurrences table (date, status, registered/capacity,
  net revenue) + the **attendee list** of the selected date (`useOccurrenceManage`). **Actions** (QR,
  mark attendance, cancel a date, match prompts) are **not duplicated** — each occurrence links to the
  existing `/occurrence/:id/checkin` manage screen. The admin events list gets an "Afficher" link +
  title link per row.

Rationale: the brain's APIs already cover everything, so this is a pure presentation layer (ADR-003)
— thin routes + TanStack Query hooks (ADR-044), nested under the existing surface layouts (ADR-062),
Boulevard styling via tokens (ADR-063). Reusing the dedicated manage screen for admin actions avoids a
second copy of the check-in UI. `useOccurrenceManage` gained an `enabled` guard (no fetch on empty id).

Consequences: no migration, no new endpoint, no new pytest story (the underlying endpoints keep their
existing stories). `data-testid="event-detail"` added for a future E2E journey (ADR-061). Deferred:
inline admin actions on the show page, an aggregated admin event-detail endpoint (composed client-side
for now), and i18n extraction of the new FR strings (consistent with the rest of the SPA).

## ADR-068: Admin activity feed — coarse business events, derived on read (+ job_logs for scrape)

Decision: give admins a single **activity timeline** of the system's main business events
("grosses mailles"), **derived on read** from existing tables — no write-everywhere event table, no
overlap with **Mixpanel** (which will get the granular product events, ADR-038). One endpoint
`GET /admin/activity?types=&limit=` (admin/super_admin, city-scoped like ADR-055) merges per-domain
builders into typed `ActivityItem { type, at, summary (FR), actor?, meta }`, newest-first.

- **Sources (existing rows)**: `subscription_started` (subscriptions active), `free_registration`
  (event_participants free), `paid_order` (event_orders paid — **the buyer's email is shown when there
  is no account**), `event_approved` (scraped_events approved, "(scrapé)" when from a source),
  `offer_created` (partner name or NewHere), `partner_onboarded` (partner_invitations accepted),
  `match_intent_declared` (who→who + type), `match_formed` (who↔who + types), plus extras
  `offer_redeemed`, `account_deleted` (RGPD), `user_reported`, and `admin_action` (admin_audit_logs).
- **Scrape runs** had no history (`Source.last_run_at` is overwritten), so the spec'd **`job_logs`**
  table (05-data-model) is **now implemented** (`JobLog`, ORM attr `meta` / DB column `metadata`, like
  audit) and the ingestion runner writes a `started` + `finished` row per `run_source` (source name +
  candidate count). The feed surfaces them as `scrape_started`/`scrape_finished`. Scrape + admin
  actions are **platform-ops → global** (not city-restricted), consistent with ADR-055's global
  counters; everything else is city-scoped via `Event.city_id` / `User.city_id` / `Offer.city_id`.
- **Affiliate-link clicks: deferred.** There is **no click/redirect tracking** today and public
  affiliate redirects are themselves deferred (ADR-017). Building it = a redirect endpoint
  (`/r/{code}` → record a click row → 302) + a `affiliate_clicks` table — a separate mini-feature.
  Until then the feed shows **offer redemptions** (`offer_redeemed`) as the comparable engagement
  signal. Flagged, not silently dropped.
- **Frontend**: the admin `audit` route becomes the **Activité** feed (`components/admin/activity-feed.tsx`)
  with grouped filter chips (CSV of types) → `useAdminActivity`; admin actions are one type among
  others. Nav label `nav.admin.audit` → Activité/Activity/Actividad. `data-testid="admin-activity"`.

Rationale: derive-on-read keeps it cheap, leak-free and consistent with the read-only pilotage already
chosen (ADR-055), and avoids duplicating Mixpanel. `job_logs` is the one new persistence, and it was
already in the data model — implementing it (not a bespoke scrape-run table) keeps the schema honest.

Consequences: new `JobLog` model + migration `f3a9c2d1e5b7`; `services/activity.py` +
`schemas/activity.py` + `GET /admin/activity`; ingestion writes job_logs; story
`test_admin_activity_journey`. Deferred: affiliate-click tracking, manual-event-published as its own
type (only scraped-approved is surfaced as "modéré"), per-type pagination/cursor, i18n of the FR
summaries (server-rendered FR for now), and a job_logs read for non-scrape jobs.

## ADR-069: Admin-curated event recommendations — manual compute, review with scores, selective send

Decision: Beyond the automatic weekly digest (ADR-051), the back-office gets a **human-in-the-loop** recommendation surface: an admin **manually triggers** an affinity computation over the city's members, **reviews** the scored matches on screen, **selects** which (member, event) pairs to push, and **sends** them. It is built entirely on the existing M4 engine — no new ranking. The send reuses the channel-agnostic notification layer (ADR-020): **email now**, WhatsApp later (Twilio not yet configured).

Model:

- **Compute** (`POST /admin/recommendations/compute?per_user=N`, admin-only, city-scoped): for each active member, calls `recommend()` (prefs categories + free-text `interests` → BGE-M3 embed → Qdrant → reranker; ADR-028/019) and returns, per member, their top-N events with the **Qdrant cosine score** (surfaced as a 0–100% affinity score so the operator can spot the best matches), the explanation `reason`, the next occurrence date, and an `already_sent` flag. Members with no signals/hits are omitted.
- **Send** (`POST /admin/recommendations/send`, body = selected `{user_id, event_id}` pairs): pushes each via `notify_recommendation`, which now stamps `event_id` into the notification payload so anti-spam is **per-event**. Anti-spam mirrors the digest window (`recommendation_min_interval_days`): a pair pushed within it is **skipped and reported**, not re-sent (default on; the admin can override per request).
- **Frontend**: `/admin/recommendations` (nav `Recommandations`, ADR-062) — "Calculer les matchs" → per-member cards (affinity chips + scored, checkbox-selectable event list) → "Envoyer la sélection (N)" → toast with sent/skipped. Score badge color-cues by tier.

Rationale: the engine already produces affinity-ranked, scored, explained recommendations; the missing piece is operator **curation and trust** (see scores, pick, push) before a fully-automated push — valuable while the catalog and embeddings are still being tuned, and while the only live channel is email. Reusing `recommend()` + the notification layer keeps it a thin surface, not a second ranking system.

Consequences: `services/admin_recommendations.py` (`compute_recommendations`, `send_recommendations`, per-event `_recently_recommended`), `schemas/admin_recommendation.py`, `GET`-free admin router (`POST .../compute`, `POST .../send`), `notify_recommendation` gains `event_id` in its payload (digest updated to pass it), FE query module + route + nav entry (fr/en/es), story `test_admin_recommendations_journey`. Deferred: event→users orientation (push one event to its best-matching audience), a min-score filter / paging for large memberships, WhatsApp channel (ADR-007), and persisting "campaigns" (today the `event_recommendation` notification is the only record).

## ADR-070: Post-event match-prompt observability + manual send from the admin funnel

Decision: The admin matching funnel (ADR-055) gains **match-prompt observability** and a **manual send** control, so an operator can see whether the post-event "you can match" emails went out for an occurrence and **trigger them by hand** — the human counterpart to the daily auto-sweep (ADR-050). This is needed because the sweep's scheduler is **not yet deployed** (only the ingestion `run-due` systemd timer ships; ADR-036), so without a manual path no matching email fires on staging/prod.

Model:

- **No new DB data.** The prompt state is already `event_participants.prompted_at` (stamped by `send_match_prompts`, ADR-050). The funnel row (`OccurrenceMatchStats`, `/admin/matching/occurrences`) gains derived fields: `matchable_attended` (eligibility = matchable AND attended), `prompted` (how many of those already emailed), `last_prompted_at`, and `is_past`. Status is derived client-side: `Non envoyés` / `Partiel N/M` / `Envoyés N/M`.
- **Send reuses the existing endpoint** — no new backend route. The funnel button POSTs `/occurrences/{id}/match-invites` (`trigger_match_invites` → `send_match_prompts`), which is already **ownership-scoped** via `assert_can_manage` (admin = city, partner = own events) and idempotent (`prompted_at`). A dedicated `/admin/matching/.../send-prompts` route was prototyped then dropped as a pure duplicate.
- **Frontend**: the button lives in the existing "Par événement" tab (enriched, not a new tab), enabled only when `is_past && matchable_attended > prompted`; label `Lancer les emails` / `Relancer`; toast reports the count; the funnel query is invalidated so the status updates in place. The matching screen's two view toggles were also upgraded to the shadcn `Tabs` segmented control (visibility).

Rationale: attendance/opt-in/prompt state already exist; the gap was operator visibility and a trigger while the auto-sweep cron is unshipped. Reusing `match-invites` avoids a second endpoint doing the same `send_match_prompts`. Idempotent-only (no force re-send) keeps the semantics clean and can't spam already-notified members.

Consequences: `OccurrenceMatchStats` +4 derived fields (computed in `admin_matching.occurrence_match_stats`; `make types` regen), FE `useSendOccurrenceInvites` hook + enriched funnel + Tabs restyle, story `test_story_admin_sends_match_prompts_from_funnel` (prompted 0→2, idempotent 2nd send = 0). **Follow-up (separate):** ship systemd timers for the unscheduled internal sweeps — `match-prompts/run` (daily), `recommendations/send` + `occurrences/extend-horizon` (weekly), `notifications/send-pending` — generalizing the `newhere-scrape` timer pattern. Force re-send and per-occurrence send history are deferred.

## ADR-071: Post-demo hardening — transactional emails, checkout confirmation, admin event origins

Decision: A batch of fixes/features from the first client demo. Three genuine decisions (below) plus
four bug/UX fixes recorded for traceability. Guiding rule kept: reuse existing seams (notification
layer, existing endpoints) over new machinery.

Transactional emails (ADR-020/040 layer, localized fr/en/es, best-effort — never block the caller):
- **Welcome email** on account creation (`notify_welcome`, sent from `provision_user`, fired exactly
  once via `INSERT ... RETURNING` so a repeat `/auth/sync` doesn't re-send) and on partner onboarding
  (`notify_partner_welcome`, from `accept_invitation`, once — a re-accept is blocked by invite status).
  New keys `welcome`, `partner_welcome`.
- **Subscription confirmation email** (`notify_subscription_confirmation`, from `complete_subscription`,
  only on the transition to active so webhook retries don't re-email). New key `subscription_confirmation`.
  Ticket confirmation already existed (ADR-066); this closes the subscription gap.
- **Email deep-links bugfix**: templates referenced `{{ app_url }}` but nothing injected it → buttons
  fell back to the localhost default even on staging. Now injected centrally in `render_email`
  (`settings.app_url`). Infra was already correct.

Checkout confirmation (frontend): after real Stripe hosted Checkout the SPA had left the page, so the
mutation's success toast never ran. `/app` now reads Stripe's return `?checkout=success|cancelled`,
shows a toaster, refetches (so the 402 gate lifts once the webhook activated the sub), and clears the
param. Success/cancel URLs already point at `{app_url}/app?checkout=…` (tickets + subs).

Admin event origins (API contract change): partner events were invisible in the back-office because
`GET /admin/events` was called with a hardcoded `first_party=true` (forcing `partner_id IS NULL`).
Replaced the `first_party`+`source` params with a single `origin` = `internal` (partner-less, manual) |
`scraped` (`source_type="scraper"`) | `partner` (`partner_id NOT NULL`) | unset (all). FE gains a
"Partenaires" tab + per-row partner badge; hook renamed `useAdminEventsPage(origin)`. NB: the member
`/events` endpoint keeps its own `first_party` param (unchanged). Also: `EventDetail` now carries
`source_type` (was only on `EventSummary`) so detail pages can label scraped-origin events
**"Sélectionné par NewHere"** (curated) rather than authored-by — a `curated` prop on `PublisherBadge`,
data model unchanged (publisher stays the NewHere brand).

UX fixes: offer redeem counter double-counted (optimistic local increment + refetched server count →
"2 fois" for one use) — dropped the optimistic add, display the server-authoritative count. Partner
invite accept showed a doomed "Accepter" button when signed in as a different account (backend rightly
returns `invite_email_mismatch`); the logged-in branch now checks `me.email === invite.email` and
offers sign-out to use the invited address instead.

Consequences: `notifications.py` (+3 notify fns, title/body dicts), `identity.py`, `invitations.py`,
`subscriptions.py`, `email_render.py`; templates `welcome`/`partner_welcome`/`subscription_confirmation`
`.fr.mjml`; `EventDetail.source_type` + `build_detail`; `/admin/events` `origin` param; FE
`app/layout.tsx` (checkout toaster), `offer-redeem-dialog.tsx`, `partner-accept.tsx`,
`publisher-badge.tsx` + event card/detail callers, `events.tsx`/`events.ts`. Stories: welcome (member +
partner), subscription confirmation (once, idempotent), email app_url regression, scraped `source_type`,
admin events `origin=partner`. `make types` regen. Notifications still land in Mailpit on staging
(dev_email); real Brevo/Twilio remain unbuilt.

## ADR-072: Partner content moderation — events AND offers reviewed before they go live

**Context.** Until now a partner self-published: `create_event`/`update_event` and
`create_offer`/`update_offer` wrote `status` verbatim with **no role clamp**, so a `partner_admin`
could `POST {status:"published"}` and reach members immediately with zero NewHere oversight
(ADR-046 explicitly had no review step). The client requires that **every partner-created event and
offer be validated by NewHere** before members can see it, with the partner emailed on the decision
(and, on refusal, told why).

**Decision.** Introduce a review gate on both first-party domains, keyed on the **actor's role**, not
on `partner_id`:

- **Statuses.** Events gain `pending_review` and `rejected` (set becomes
  `draft | pending_review | published | rejected`; `archived` is added by ADR-073). Offers extend
  their set the same way (`draft | pending_review | published | rejected | archived`). A new nullable
  `moderation_note` column on `events` and `offers` holds the **rejection reason** (cleared on
  resubmit/approve).
- **Who publishes.** A NewHere **admin/super_admin** publishes directly (first-party content is
  trusted, ADR-048). A **partner actor can never self-publish**: their requested status is resolved to
  `draft` (save) or `pending_review` (submit) — a requested `published` is clamped to
  `pending_review`, and `rejected` is not settable by a partner. This is a single shared helper
  (`services/content_moderation.py`) so events and offers behave identically.
- **Editing a live item re-queues it.** When a **partner** edits a currently-`published` event/offer
  (a field edit through `update_*`, with no explicit status), the item drops back to `pending_review`
  until re-approved. Rationale: an approved item must not be silently mutated post-approval. Tradeoff:
  a typo fix briefly unpublishes the item — accepted for MVP, the partner UI warns of it. **Known
  gap:** image add/remove goes through the separate `POST /images` attach flow, which does **not**
  re-trigger review (documented, deferred).
- **Approve / reject.** Admin-only endpoints transition `pending_review → published`
  (`POST /admin/events/{id}/approve`, `POST /admin/offers/{id}/approve`) or `pending_review → rejected`
  with a mandatory reason (`.../reject`, body `{reason}`). Approve stamps `published_at` and clears the
  note; reject stores the reason in `moderation_note`. Audited via the existing logger.
- **Notification.** On either decision the partner's org members are emailed (best-effort, transactional,
  like the welcome mails ADR-071): one notification `type="partner_content_decision"` with a single
  template `partner_content_decision.fr.mjml` (title/body carry the specifics + a CTA to `/partner`).
  The approved copy says it's live; the rejected copy includes the reason.
- **Visibility.** Member reads already force `status == "published"` (events route, offers list), so
  `pending_review`/`rejected` are auto-hidden — no read change needed. Partner list endpoints return
  **all** statuses so the partner sees "en attente" / "refusé (motif)". Admin lists can filter
  `status=pending_review` to work the queue (ADR-064 pagination + ADR-071 `origin`).

**Consequences.** `EVENT_STATUSES` constant + `moderation_note` on `events`; `OFFER_STATUSES` extended
+ `moderation_note` on `offers` (one migration). `create_*/update_*` route status through the shared
resolver; new `approve_*/reject_*` services + `/admin/*/{id}/approve|reject` routes; `moderation_note`
exposed on the event/offer summary + detail schemas so the partner reads the reason. Emails:
`notify_partner_content_decision` + one template. Frontend: partner "Publier" → **"Soumettre à
validation"**, status + rejection-reason shown, an edit-re-queues warning; admin gets **Accepter /
Refuser (motif)** actions on `pending_review` partner items. Existing self-published partner data stays
`published` (no retroactive unpublish). Stories: partner submit → admin approve → member sees it; admin
reject with reason → partner sees the reason + gets the email; partner cannot self-publish; partner
edit of a published item re-queues it. **Deferred:** admin-notify-on-submit (admin works the queue for
now); a "trusted partner" auto-approve exemption; a review SLA. **Amends ADR-046** (offers were
"published directly"); tightens the partner paths of ADR-031/048.

## ADR-073: Deleting vs archiving events/offers, with a refund path for paid events

**Context.** Partners and admins had no way to remove an event or offer: no DELETE endpoint, and
events had no `archived` state (offers did but with no refund handling). The client needs to (a)
delete a mistake if nobody engaged with it, (b) otherwise archive it (hide, keep the record), and —
for a **paid** event — refund the ticket holders, with NewHere able to look up who to refund
(including Stripe references) and be alerted when a partner triggers refunds.

**Decision.**

- **Delete (hard) only when untouched.** `DELETE /events/{id}` removes an event and its dependent
  rows (occurrences, categories, images, translations) **only if it has no participants** across all
  occurrences; otherwise `409 event_has_participants`. `DELETE /offers/{id}` removes an offer **only
  if it has no redemptions**; otherwise `409 offer_has_redemptions`. Authorized like edit (the owning
  partner or a NewHere admin). This is the "I made a mistake, nobody saw it" path.

- **Archive when it has history.** `POST /events/{id}/archive` sets `status="archived"` (added to the
  event lifecycle, ADR-072) — hidden from members (reads already force `published`) but kept in the
  DB. Archiving **cancels every scheduled occurrence** by reusing the existing per-occurrence
  cancel+refund machinery (ADR-031): paid orders are marked `refunded` and become the refund list,
  registrants are emailed the (existing) cancellation notice that already promises a refund. Offers
  keep their simpler `archived` status (no seats, no refund).

- **Refund is recorded, executed manually in Stripe.** No automated Stripe refund at MVP (consistent
  with ADR-031). To make the manual refund one-click, `event_orders` gains
  **`stripe_payment_intent_id`** (captured from `checkout.session.completed`); the operator refunds
  the PaymentIntent in the Stripe dashboard. A new admin read model
  `GET /admin/events/{id}/orders` lists the event's paid/refunded orders with attendee name/email,
  amount, and the Stripe session + payment-intent ids — so NewHere can see **who to refund** for an
  archived paid event. Admin-only: Stripe references are never exposed to partners.

- **Partner-triggered refunds alert NewHere.** When a **partner** archives a **paid** event (one with
  paid orders), NewHere admins in the event's city are emailed (`notify_newhere_refunds_needed`, new
  type `newhere_refunds_needed`) so they action the refunds. An admin archiving doesn't self-notify.

**Consequences.** Migration adds `event_orders.stripe_payment_intent_id`; `complete_order` + the
Stripe webhook capture it (stub path leaves it null). `cancel_occurrence` is refactored to share a
`_cancel_and_refund_occurrence` helper reused by `archive_event`. New services `delete_event`,
`archive_event`, `delete_offer`; endpoints `DELETE /events/{id}`, `POST /events/{id}/archive`,
`GET /admin/events/{id}/orders`, `DELETE /offers/{id}`. New email `notify_newhere_refunds_needed`
(reuses a small template). Frontend: delete + archive actions on the partner and admin event lists
(confirm dialogs, ADR reuse of `ConfirmDialog`), a delete action on offers, and an admin
"À rembourser" list on an archived paid event's detail. Stories: delete blocked when participants
exist; archive a paid event refunds + emails registrants; partner archive alerts NewHere; admin
refund-list carries the Stripe payment-intent. **Deferred:** automated Stripe refunds; refund status
tracking per order beyond `refunded`. Builds on ADR-031 (occurrence cancel/refund) and ADR-072
(archived status).

## ADR-074: A published event is discoverable immediately — index on publish + paginate + self-hydrating recommendations

**Context.** A partner event that an admin approved (`pending_review → published`) — or an admin
event created directly as `published` — did not appear on the member surfaces, even though its
status, city and future occurrences were all correct. Three independent gaps, all on the *discovery*
path (never on the moderation path, which worked):

1. **Not indexed in Qdrant.** Only two callers embed events: the batch worker
   `POST /internal/embeddings/run` (a cron) and `approve_scraped_event` (ingestion). The normal
   publish paths — `create_event`, `update_event`, `approve_event` — never called `embed_event`, so a
   freshly published event stayed absent from the `events` Qdrant collection until the next cron tick.
   During that window it could not be a candidate on the embedding-based recommendation path
   (`recommend()` only considers Qdrant hits). This is the primary cause and exactly what a demo/test
   hits: publish, then look immediately.
2. **Discover cross-referenced a capped list.** `GET /recommendations/events` returned only
   `{event_id, score, reason}`; the Discover screen hydrated each card by looking the id up in a
   separate `GET /events?status=published` response — which is `LIMIT 20`, ordered first-party before
   partner. With >20 published events, a recommended (partner) event fell outside that page and its
   card silently disappeared, even once the reco endpoint returned it.
3. **No pagination on the member catalog.** `GET /events` returned a single `LIMIT`-capped list with
   no `offset`; the "Trouver des événements" finder could never show more than 20, and partner events
   (ordered after first-party) were structurally unreachable.

**Decision.**

- **Index into Qdrant on publish (best-effort).** A shared `index_event_best_effort(db, index, event)`
  (in `workers/embedding.py`) wraps `embed_event` in a try/except that logs and swallows — Qdrant is
  derived/rebuildable (ADR-006), so a failure (Qdrant down) leaves the event un-indexed for the batch
  worker to pick up, rather than blocking the write. `create_event`, `update_event` and `approve_event`
  call it whenever the resulting `event.status == "published"` (create-as-published, approve, and any
  edit of a published event — the last also refreshes the payload: occurrence dates, categories,
  languages). The three routes inject `index: VectorIndex = Depends(get_vector_index)` and pass it
  through; `approve_scraped_event` is refactored onto the same helper. Un-publishing is unchanged:
  `recommend()` already re-checks `status == "published"` from Postgres, so a stale point for an
  archived event is filtered at read time.
- **Recommendations are self-hydrating.** `RecommendationItem` gains `summary: EventSummary`
  (the reco route already loads each `Event`; it now builds the summary + cover). Discover renders
  the reco cards directly and no longer intersects with `GET /events` — its own limit (default 10) is
  the only cap, and no reco is ever dropped for being outside a separate page.
- **Paginate `GET /events`.** Add `offset: int = Query(default=0, ge=0)` (mirrors `GET /admin/events`,
  ADR-064); the response stays `list[EventSummary]` (non-breaking for the other consumers), and the
  finder pages via TanStack `useInfiniteQuery` with a "Charger plus" button — a full page (== limit)
  means there may be more.

**Consequences.** Backend: new `index_event_best_effort`; `index` threaded through
`create_event`/`update_event`/`approve_event` + their routes; `offset` on `GET /events`; `summary` on
`RecommendationItem` hydrated in the reco route. Frontend: `discover.tsx` drops `useEvents()` and maps
reco summaries; `useFilteredEvents` becomes a `useInfiniteQuery` with load-more; types regenerated.
Stories: a member with matching interests sees an event **immediately** after an admin approves it,
with no `POST /internal/embeddings/run` in between; the finder pages past the first 20. Builds on
ADR-004/006 (derived index, workers-as-services), ADR-028 (reco pipeline), ADR-064 (offset paging),
ADR-072 (moderation → publish).

## ADR-075: Offers carry a facial price; the affiliate-link type belongs to NewHere; "offre" is displayed as "Service & Produit"

**Context.** Client review of 2026-07-25. Three points landed on the offer domain at once:

1. Offers will eventually be visible **outside** the app (the public WordPress embed, ADR-017), where
   the reader is not a member. `offers` carried only `discount_pct` and `gift_text` — a percentage
   with nothing to apply it to. A non-member could not be shown what membership is worth.
2. `affiliate_link` was already in the `OFFER_TYPES` vocabulary (ADR-046) but was unusable: there was
   no field for the destination URL, and *any* partner could select the type. An affiliate link is a
   NewHere commercial arrangement — the partner supplies the URL off-band, NewHere enters it.
3. The word "offre" reads as a discount voucher; the catalogue is really services and products.

**Decision.**

- **`offers.price_cents`** — the facial price a non-member pays at the merchant. Display-only: an
  offer is never paid through the app (the member redeems in store), so there is no checkout, no
  Stripe object, and **no `currency` column** — EUR at MVP like every other amount, one active city
  (ADR-013). `discount_pct` becomes explicitly *the member discount applied to that price*. The card,
  the detail and the public embed all render "facial struck through → member price", via a shared
  `formatPrice` / `memberPriceCents` in `frontend/src/lib/pricing.ts` (also used by events, whose
  `EventSummary` gained `member_discount_pct` for the same reason).
- **`offers.affiliate_url`** + **staff-only `affiliate_link`**. `STAFF_ONLY_OFFER_TYPES` in
  `services/offers.py` refuses the type and the URL for a non-admin (403), and refuses a URL on any
  other type (422). The partner form hides the type (`OFFER_TYPES[].staffOnly` +
  `OfferForm withStaffTypes`) — but the server check is what enforces it, per ADR-014. On the member
  surface an affiliate offer's action becomes "Y aller" (an external link), not "Utiliser l'offre":
  it is redeemed on the partner's own site, so there is nothing to show a merchant.
- **Vocabulary: "offre" → "Service & Produit"** in *display strings only*, fr/en/es. The table, the
  API fields, the routes and the code keep `offer`/`offers`: this is wording, not a refactor, and
  renaming the contract would break every consumer for a label change. French articles and agreement
  were adjusted per string rather than swept by regex ("valider l'offre" → "valider votre avantage").

**Consequences.** Migration `f2b3c4d5e6a8` adds both columns. `OfferSummary`/`OfferDetail` expose
`price_cents` + `affiliate_url`; `OfferCreate`/`OfferUpdate` accept them (with `clear_price_cents`,
mirroring `clear_ends_at`). The admin edit body now also sends `discount_pct`/`gift_text`, which it
had silently been dropping. Stories: an offer carries a facial price and a member discount through
list and detail; a partner is refused the affiliate type and the URL; a URL without the matching type
is refused. **Deferred:** click tracking on affiliate links; a `currency` column if a second country
appears. Builds on ADR-046 (offer lifecycle), ADR-048 (first-party), ADR-014 (deny-by-default),
ADR-017 (public embed), ADR-072 (partner review).

## ADR-076: The refund recap is an email, not a screen; the ticket confirmation is the proof of registration

**Context.** Client review of 2026-07-25, on the money-back path and the ticket email.

- Archiving a paid event (or cancelling one date) already refunded the orders and emailed the
  attendees, and `GET /admin/events/{id}/orders` already carried `stripe_payment_intent_id`
  (ADR-073). But the person who actually has to issue the refunds got either nothing (an *admin*
  archive notified no one — the list existed only in the HTTP response they'd already navigated away
  from) or, on a *partner* archive, a mail whose entire content was a "open the back-office" button.
- The ticket email offered "Voir mon billet", linking to `/app` — **there is no ticket screen**. It
  also showed the bare `qr_code` (`tkt_…`), which the client read as an opaque Stripe reference.

**Decision.**

- **Refund recap by email, to whoever must act.** `notify_newhere_refunds_needed` now takes the
  `refunds` list (not just its count) and renders one row per attendee: name, email, amount, and a
  **deep link to the Stripe payment** (`dashboard.stripe.com[/test]/payments/{pi}`, the `/test`
  segment derived from the configured key so a staging mail never points at the live dashboard). An
  order with no payment intent (stub mode, legacy row) renders an explicit "look it up manually"
  instead of a dead link. It fires on **every** archive that produces refunds — admin or partner —
  and on **occurrence cancel**, which refunds identically and previously notified no one.
  `list_event_orders_unchecked` is the read model without the authz check, for this caller which has
  no acting user; it is deliberately not routable.
- **The ticket email is the proof.** No "my ticket" screen exists, so the email carries the whole
  recap — holder, event, date, venue, amount, entry code — and states that it stands as the
  justificatif at the door. The CTA becomes "Retour sur l'app". `qr_code` is **kept** (the door
  scans it) but labelled "code d'entrée", so it reads as what it is.

**Consequences.** `notify_ticket_confirmation` gains `holder_name`/`venue`; `tickets._send_confirmation`
passes them. Both MJML templates gain a table. Stories: an admin archiving their own paid event gets
a named recap with amount + Stripe state; cancelling one date does the same; the ticket payload
carries the full recap. **Deferred:** issuing refunds from the back-office via the Stripe API (still
manual, ADR-073); per-order refund status beyond `refunded`.

## ADR-077: Two public embeddable lists (events, Services & Produits), and /public bypasses the staging wall

**Context.** ADR-017 defined the public surface as an events-only iframe on the WordPress corporate
site, and what shipped was a **single per-event page** (`/public/events/{slug}`) reachable only if you
already knew the slug. There was no way to *browse*: no list endpoint, no list screen, and nothing at
all for offers. The client asked for two clean iframes — upcoming events, and the offer catalogue —
each paginated with a small filter engine.

Two constraints shape the design. A public request carries **no user**, so the tenant cannot be
derived from a JWT. And on staging every browsable UI sits behind a basicAuth wall (ADR-056), which a
browser **cannot prompt for inside an iframe** — the frame just comes back empty.

**Decision.**

- **`GET /public/events` and `GET /public/offers`**, offset-paginated (`items/total/limit/offset`,
  like ADR-064) with a deliberately low ceiling (`limit ≤ 50`): the embed is a browsable list, not a
  bulk export. Filters are the small set the widget renders — events by `category`/`is_free`/`q`,
  offers by `offer_type`/`q`. Plus **`GET /public/categories`**, because the app's `/categories`
  requires a session and the embed needs the filter vocabulary.
- **Tenant = `resolve_current_city(db)`** (ADR-013/057), not a query parameter: with one active city
  hidden from the UI, the deployment decides, and a caller cannot pivot to another city's data.
- **Events are "upcoming"**: only events with a scheduled future occurrence. A past-only event has
  nothing left to sell and would be dead weight on the corporate site. Offers reuse the member
  active-window rule (published, between `starts_at`/`ends_at`, nulls open-ended).
- **Cards carry the facial price *and* the member discount** (ADR-075), so the embed shows an outside
  visitor exactly what a membership would save them. That is the conversion argument, and the reason
  `offers.price_cents` exists at all.
- **Screens** are `routes/public-events.tsx` / `routes/public-offers.tsx` — no `AppShell`, no nav, no
  session — sharing a narrow `components/public/embed.tsx` (frame + pager + empty). The events list
  links to the existing per-event widget, which keeps owning registration/checkout.
- **Traefik: `/public` (and `/assets`) bypass the staging basicAuth**, via a priority-100 router with
  no middleware. `/assets` has to be exempt too or the embed loads `index.html` and then 401s on its
  own JS. That hands the SPA bundle to anyone who asks — it is not a secret, every logged-in user
  downloads it, and authorization lives in the API (ADR-014) — so the wall still does its real job of
  keeping staging *data* out of sight. Production is unaffected (the flag is off, no extra router).

**Consequences.** New `PublicEventCard/Page`, `PublicOfferCard/Page`, `PublicCategory` schemas;
`public_event_list`/`public_offer_list`/`public_categories` services; three routes; two screens; one
Traefik router. Stories: an anonymous visitor pages through published upcoming events and never sees
a draft, filters by category/price/keyword, browses the offer catalogue with its member pricing, and
an oversized `limit` is refused. **Deferred:** rate limiting on `/public/*` (still open from ADR-017);
a drop-in `<script>` embed snippet instead of a hand-written `<iframe>`; SEO-friendly native
WordPress rendering (explicitly out of scope, ADR-017).

## ADR-078: The catalogue is chronological and only shows what is still attendable; the member surface ignores staff roles

**Context.** A client-commissioned audit of staging (2026-08-17, beta targeted 24/08) reported that
the member home was "a wall of dead cards": 9 of 11 recommendations showed *no date left* and a
greyed-out button. It also reported expired and unvalidated offers being served to members, and
accented titles producing broken URLs (`…-saint-guilhem-le-d-sert`). Nat's own feedback, from a
different angle, asked for the catalogue to be ordered by date instead of by recency of creation.

Three distinct causes, one of them not what the audit thought:

1. **Nothing filtered on "still has a date ahead."** `GET /events` ordered by `created_at DESC` and
   never excluded events whose occurrences had all passed; `recommend()` only checked
   `status == 'published'`, and the cold-start `_popular_events()` joined occurrences without a
   date predicate. A new member with no signals therefore got the *oldest* events in the city.
2. **The member surface applied staff privileges.** `list_events`/`list_offers` branched on
   `is_staff` and, absent an explicit `status`, skipped the published-only *and* active-window
   filters entirely. The auditor worked from an admin session, so what they saw on `/app/offers`
   was the editorial view. The moderation and expiry rules were in fact never broken for members —
   but the surface was untestable from a staff account, which is a real defect of its own.
3. **`_slugify` deleted accented letters** instead of transliterating them.

**Decision.**

- **A listed event has a scheduled occurrence ahead of now.** One correlated subquery
  (`min(start_at)` over `status='scheduled' AND start_at >= now`) both filters and orders
  `GET /events`. It reuses `build_summary`'s exact predicate, so a listed event always renders a
  date. `include_past=true` opts back into the whole catalogue for the back-office and a future
  "past events" tab. Every recommendation path goes through the same `_has_upcoming_occurrence()`
  EXISTS — including a re-check of Qdrant hits against Postgres, since the index is derived and
  lags (ADR-006).
- **Ordering is chronological: soonest first.** `is_featured` still hoists (ADR-048 — an explicit
  editorial lever), but the "NewHere before partner" tiebreak is **dropped**: a catalogue of dated
  things reads by date, and publisher priority silently scrambled it. `created_at` only breaks ties.
- **Role never widens a surface.** The member endpoints apply the member rules to everyone; an
  editorial view is obtained by *asking* for it (`?status=`), which stays staff-only. A staff
  account browsing `/app` now sees precisely what a member sees.
- **Slugs transliterate (NFKD → ASCII).** Because slugs are minted once at creation and links get
  shared, a new nullable `events.previous_slug` keeps the old URL resolving, and the data migration
  that re-slugs existing rows fills it. Both the member detail route and the public event page fall
  back to it.

**Consequences.** Migration `a1b2c3d4e5f9` (column + backfill). `GET /events` gains `include_past`.
The `is_featured` story is rewritten to assert hoisting against a *later* date (it previously passed
on a microsecond accident), and the "NewHere leads partner" story is replaced by a date-ordering one.
Stories in `test_discovery_freshness_journey.py`. **Deferred:** a member-facing "past events" tab
(the endpoint supports it, the screen doesn't yet); redirecting `previous_slug` hits to the canonical
URL rather than serving them in place.

## ADR-079: Moderation is an action, not a list — resolvable reports, account suspension, blocking from Rencontres, and a legal footer on every email

**Context.** Two independent reviews landed on the same gap. The 2026-08-17 audit found
`/admin/moderation` to be a wall of text: it listed a report and offered no button, no timestamp,
no link to the account. Nat's feedback found the member-side half: you could only block someone
from the participant list of the event where you met them, and the person you blocked stayed in
your own "Rencontres" list, contact details included.

That matters more here than on an average product. NewHere offers a **Romantique** matching mode
to people who have just moved to a city and know nobody, and a match **reveals contact channels**
(ADR-024). Opening that to beta testers with no way to act on a report is the one risk not worth
taking. Nat separately asked for the company's legal notice on every outgoing email.

**Decision.**

- **A report is closed with an explicit outcome.** `POST /admin/reports/{id}/resolve` takes
  `action ∈ {dismiss, warn, suspend}` plus an optional note, and writes `resolution`,
  `resolution_note`, `resolved_by_id`, `resolved_at` on `user_reports`. One endpoint rather than
  three: the moderator's act is always "close this, this way", and the outcome is the payload.
  Re-resolving is a 409 — a decision is not something you take twice.
- **`warn` and `suspend` always email the member**, localized fr/en/es. A sanction nobody is told
  about is not a sanction, and support cannot answer "why can't I log in". Best-effort: a mail
  failure never rolls back the decision.
- **Suspension reuses `users.status`** (`active | suspended | anonymized`), which
  `get_current_user` already gates on. `POST /admin/users/{id}/suspension` toggles it outside any
  report, for the member sheet. An anonymized account cannot be suspended — it is already gone
  (ADR-015) — and an admin cannot suspend themselves.
- **`account_suspended` / `account_closed` are their own error codes, but stay 401.** The session
  must be dropped and the person sent to login either way; only the `code` differs, so the login
  screen can say what actually happened instead of "unknown account".
- **Blocking and reporting are reachable from the connections list**: `POST /matches/block` and
  `POST /matches/report`, keyed by `user_id`. The occurrence-scoped endpoints stay (that is where
  you meet someone), but the screen you use when you want out is Rencontres. And
  `list_user_matches` now filters `blocked_user_ids` — blocking someone and still seeing their
  phone number is the opposite of what the button promises.
- **The queue carries what it takes to decide**: both parties by id *and* display name, the
  reported account's status, `reports_against_user` (one report is noise, three is a pattern),
  the resolution, and a `status` filter so "open" is the working list.
- **The legal notice lives in `_layout.mjml`, outside any overridable block**, and is injected by
  `render_email` from settings (`legal_entity/address/siren/rcs/capital/vat/website/extra`, with
  `legal_extra_{en,es}` falling back to fr). Config, not template literals: the company details
  change without touching 13 templates, and no sender can forget it.

**Consequences.** Migration `b2c3d4e5f6aa`. New schemas `ResolveReportRequest`,
`SuspendUserRequest`, `BlockUserRequest`, `ReportFromMatchesRequest`; `AdminReport` widened.
Stories in `test_moderation_actions_journey.py`. **Deferred:** the reported conversation/context
(there are no in-app messages to attach yet); a per-member moderation history on the member sheet;
"trusted member" exemptions; an appeal flow beyond replying to the email.

## ADR-080: A member sheet in the back-office, searchable by name

**Context.** `/admin/members` listed email, plan, registration count and roles — and nothing was
clickable. The 2026-08-17 audit: *"Pendant une bêta, votre principal travail sera de comprendre ce
que fait chaque testeur. Cet écran ne vous le permettra pas."* Search matched the email column
only, so looking someone up after an event — when you have a name, not an address — failed. Nat
asked for the same three things: a member sheet, search by first/last name or email, and the
ability to delete an account.

**Decision.**

- **`GET /admin/users/{id}` returns the whole account in one read-only payload**: identity and
  contact channels, locale, status, roles, city, interests/languages/preferred categories, the
  full subscription history, every registration with its attendance status, the reciprocal
  matches, and the two report counters (filed / against). Read-only on purpose — the actions live
  on their own endpoints (suspension, deletion), so the sheet stays a safe thing to open.
- **Matches show both the displayed type and the real ones.** The "everything but a perfect
  agreement displays as *ami*" rule (ADR-024) is a courtesy between members, not something hidden
  from moderation, which needs the truth to judge a report.
- **Search matches `display_name` OR `email`**, case-insensitive.
- **Suspended accounts stay in the list**, with their status on the row. Filtering them out is
  exactly how a moderation decision gets lost and can never be undone.
- **`DELETE /admin/users/{id}` reuses `anonymize_account`** — the same immediate anonymization as
  a self-service GDPR erasure (ADR-015), audited. There is no hard delete, and the admin cannot
  delete their own account from here (that lives in their profile). To merely cut access, suspend
  (ADR-079).

**Consequences.** New `AdminMemberDetail`/`AdminMemberSubscription`/`AdminMemberRegistration`/
`AdminMemberMatch` schemas; `AdminUserRow` gains `status`/`avatar_url`/`created_at`. Stories in
`test_admin_member_sheet_journey.py`. **Deferred:** filters and sorting beyond the search box; CSV
export; an in-sheet moderation history.

## ADR-081: One live subscription per account, and a status that tells the truth

**Context.** Reading `/admin/payments`, the 2026-08-17 audit found members carrying **two `active`
subscriptions at once** (one even mixing `active` and `incomplete`), and paid periods that had
ended weeks earlier still labelled `active`. It flagged a double-billing risk. Three separate
defects were behind it:

1. `create_subscription_checkout` never checked for a running subscription. On stub mode that is
   just a stray row; on real Stripe it is a second subscription and a second charge, every month.
2. Nothing ever closed out an expired subscription in stub mode. Real mode gets
   `customer.subscription.deleted` from Stripe and `mark_subscription_ended` handles it — locally
   the row simply stayed `active` forever.
3. The back-office read `Subscription.status` **raw**, while the access gate reads
   `current_period_end`. So the gate was right and the screen was wrong — including the dashboard's
   `subs_active` counter, which was inflated by long-dead subscriptions.

**Decision.**

- **A checkout is refused while a subscription is live** → `subscription_already_active` (409).
- **Changing your mind is a resume, not a new purchase.** `POST /account/resume-subscription`
  clears `cancel_at_period_end` (and the Stripe flag, via a new `resume_subscription` on the
  payment port). Without it the only way back was to subscribe again — precisely the double-billing
  path. Idempotent.
- **`effective_status(sub)` is what the back-office displays**: the stored `incomplete | active |
  canceled`, plus **`expired`** (period over, row not swept yet) and **`cancelling`** (scheduled to
  end). `SubscriptionRow` carries both it and `stored_status`, so a drift between the two is
  visible rather than silently papered over. The dashboard counts only subscriptions inside their
  period.
- **`lapse_expired_subscriptions()` sweeps the rows**, behind `POST /internal/subscriptions/lapse`
  on a daily timer (ADR-082). Idempotent, and it backdates `canceled_at` to the period end rather
  than to the sweep, so the data does not encode when the cron happened to run.

**Consequences.** No migration (existing columns). New error code, one endpoint each on the account
and internal routers, `resume_subscription` on the `PaymentProvider` protocol + both impls. Stories
in `test_subscription_integrity_journey.py`. **Deferred:** plan changes (upgrade monthly→semiannual
mid-period); reconciling local rows against Stripe as the source of truth on a schedule.

## ADR-082: Scheduled jobs are data, not hand-copied unit files

**Context.** Seven `/internal/*` endpoints exist to be run on a schedule — pending notifications,
post-event match prompts, ingestion, embedding backfill, subscription lapse, the weekly digest,
the occurrence horizon. Exactly **one** shipped with a systemd timer (the scrape). Everything else
only ever ran when somebody pressed a button in the back-office. Both the client feedback ("envois
automatiques", "lancement automatique des emails de matching dès la fin de l'évènement") and the
ADR-070 follow-up pointed at the same hole.

**Decision.**

- **`newhere_jobs` is a list in `deploy.yml`** — `{name, description, endpoint, on_calendar,
  jitter?, timeout?}` — rendered through **one** pair of templates (`newhere-job.service.j2` /
  `newhere-job.timer.j2`) in an Ansible loop. Adding a job is a list entry, not a copied unit file.
  The single-purpose `newhere-scrape.*` templates are removed; the `scrape` entry keeps the same
  unit name, so no orphan unit is left on the host.
- **Every job is an idempotent POST**, so a double tick is harmless and `Persistent=true` can
  safely replay a tick missed while the host was down.
- **Cadence follows the promise, not convenience.** Notifications drain every 15 min (that is what
  actually puts an email in an inbox); match prompts run **hourly**, because "as soon as the event
  ends" is the product promise and a soirée ending at 23h should not wait for the morning;
  ingestion ticks daily but each source's own weekly cron decides (ADR-036); embeddings, lapse
  daily; digest and horizon weekly.
- `enable_scrape_timer=false` still installs none of them, for an environment driven by hand.

**Consequences.** Timers now exist for all seven jobs on any deploy. Emails start flowing without
a human. **Deferred:** alerting when a timer fails (`OnFailure=` + a notification unit); a
back-office view of last-run/next-run per job.

## ADR-083: One dictionary, three languages, checked by the compiler — and locale-aware formatting

**Context.** The client asked for the app fully localized in English and Spanish. The audit read
the symptom as "the English pack is incomplete": nav in English over French content, a stray
`Popular in your city.` under every card. The code said otherwise. `i18n/translations.ts` held
**136 lines covering the navigation and almost nothing else**; every other string on every screen
was a French literal in JSX. EN and ES were not 90% done, they were ~2% done. (The audit also read
`<html lang>` as pinned to English — it was pinned to `fr`, and the provider already rewrote it at
runtime.)

Two second-order problems came with it. Screens formatted dates with
`toLocaleString(undefined, …)`, which follows the *browser's* locale rather than the app's — a
French member on an English browser read English dates. And detail screens printed the raw API
string (`31/08/2026 19:05:00`, seconds included), which is a database value, not a date.

**Decision.**

- **A message is declared once, with its three translations side by side** —
  `{ fr, en, es }` — in `i18n/messages/<domain>.ts`, each file `satisfies Messages`. Three parallel
  per-locale dictionaries make a missing translation a silent French leak; this shape makes it a
  **compile error**. Domain files are merged into one flat map, so a key is global and carries its
  domain as a prefix.
- **`t(key, params)` interpolates `{name}` placeholders and picks a plural form** across a `|`
  separator via `Intl.PluralRules` — not `count > 1`, because French keeps the singular at 0 and
  English does not.
- **`useTranslation()` degrades to the stored locale outside a provider** instead of throwing.
  Nearly every component translates now; a missing provider used to turn a subtree — a portal, the
  root error boundary, a unit test — into a crash rather than a page in French.
- **`useFormat()` binds dates, times, ranges, money and numbers to the app locale.** No screen
  passes a locale around, and none can silently fall back to the browser's.
- **Controlled vocabularies are data + a message key**, not a hardcoded label map:
  `OFFER_TYPES`/`PLANS`/`CONTENT_STATUSES`/… pair the wire value with its `labelKey`, resolved by
  `useVocabulary()`. That is what ends the raw `monthly` / `pending_review` / `duplicate_suggested`
  leaking onto back-office screens.
- **The category taxonomy is translated client-side** (`category.<slug>`), falling back to the
  API's French label then to a prettified slug. Ten stable slugs (ADR-019) do not justify a
  translations table, and it ends the two-vocabularies problem the audit found: "Plein air" in the
  profile next to a raw `outdoor` tag on an event.
- **Error messages are keyed `error.<code>`** off the backend's Problem Details code (ADR-045), so
  `errorMessage()` translates; an uncatalogued code still falls back to the server's own text.
- **Emails were already localized** — the MJML shell branches on `locale` and titles/bodies come
  from per-locale Python dicts — so this ADR is frontend-only.

**Consequences.** `i18n/translations.ts` is gone, replaced by `i18n/messages/*`; new modules
`lib/format.ts`, `lib/use-format.ts`, `lib/use-vocabulary.ts`, `lib/use-category-label.ts`,
`i18n/standalone.ts`. `lib/constants.ts` no longer exports label maps. **Deferred:** extracting the
catalogue to translator-friendly files (JSON/PO) if a human translator ever takes over; a lint rule
banning bare string literals in JSX.

## ADR-084: The UI stops promising what the server will refuse — and organizers get a public contact

**Context.** Two findings that are the same mistake in different places. A partner's event/offer
form still showed a **"Statut: Brouillon / Publié" dropdown** even though ADR-072 clamps a partner
to `pending_review` server-side: the UI offered an outcome the API would never honour, which is how
the client's screenshot came back labelled "toujours ancien système". And on the member side, a
member had **no way to reach an organizer** with a question about an event — the only addresses on
file were the team members' private account emails.

**Decision.**

- **`moderated` is a prop on both content forms.** When set, the status dropdown disappears and the
  form submits through two explicit buttons — *save draft* (private) and *send to NewHere for
  review* — with a sentence saying what happens next. A surface that can publish keeps the
  dropdown. The server-side clamp is unchanged; this only stops the UI from lying about it.
- **`partners.contact_email` / `contact_phone`**: public by design, editable on the partner's own
  page and by an admin, surfaced on `PublisherInfo` and rendered on the publisher header as
  `mailto:` / `tel:` links. Deliberately separate from the team's account emails, which stay
  private — publishing those would be a data leak, not a feature.
- Smaller corrections in the same pass, each from a specific finding: `make dev-partner …` removed
  from the partner empty state (a Makefile target was on screen for a beta tester); a branded 404 /
  error page and a `HydrateFallback` (a blank white document reads as a crash on 4G); a `−0 %`
  badge suppressed and a 100% discount worded "Offert aux abonné·es"; a discount pill hidden on an
  unbookable card; the language switcher moved onto the auth screens, which is where someone who
  cannot read French first lands; a `window.confirm` replaced by the design-system dialog; images
  given `alt`, explicit dimensions and a brand-gradient placeholder; past bookings moved to their
  own section; the matching opt-in explained in a tooltip instead of being a bare switch; and the
  admin event list finally showing a date.

**Consequences.** Migration `c3d4e5f6a7bb`. `PartnerProfile`/`PartnerProfileUpdate`/`PublisherInfo`
widened. `EventSummary` gains `source_url` (a scraped card now points at the organizer instead of
pretending to sell a seat) and `OfferSummary` gains `description` (the catalogue showed a title and
a price and nothing explaining the service). **Deferred:** partner keywords and per-product T&Cs,
multi-image upload at creation, duplicate-a-content, pre-sale pricing — all requested, all larger
than a correction.

## ADR-085: What a partner actually sells — galleries, early-bird, coupons that reach the checkout

**Context.** The client's second pass (Nat, 2026-08-17) was almost entirely about the *selling*
side of the product, and every item had the same shape: the capability existed in the API but had
no way in through the UI, or it did not exist at all because nobody had needed it before there
were real partners.

- A promo code could be applied at subscription and ticket checkout **since ADR-025** — and there
  was no field to type one anywhere in the app. A partner's coupon was, in practice, unusable.
- A partner could only put **one image** on an event, in one upload, and the cover was whichever
  file happened to go first. Reordering meant deleting and re-uploading.
- There was **no early-bird price**, which is how every one of these organizers actually sells.
- Partners could create coupons for their **events** but not for their **Services & Produits** —
  the surface where a local partner has the most to give away.
- Assorted holes the same review found: no back link on detail screens, no legal footer, no
  keywords/socials/terms on a partner page, and a match email that never said *what kind* of match.

**Decision.**

- **Early-bird pricing on the event** — `presale_price_cents` + `presale_until`, both or neither.
  `services/pricing.facial_price_cents()` is the single place that answers "what does this cost
  right now", and it refuses a presale that is not actually cheaper: honouring one would overcharge
  exactly the people who booked earliest. The API exposes `effective_price_cents` *alongside* an
  unchanged `price_cents`, so every surface can strike the standard price through rather than
  recompute the rule. The member discount stacks on top of whichever price applies.
- **A promo field at every checkout.** `TicketCheckoutDialog` + `useTicketPurchase()` own the step
  once for the three card surfaces; the subscription gate grows the same field. The dialog recaps
  what is being bought before it hands over to Stripe.
- **`offer_redemption` coupons.** A third promo kind, scoped to one of the partner's own offers and
  capped by `max_uses`; the member types it in the redeem dialog and it is consumed there. **No
  Stripe coupon is mirrored** — the benefit is granted in the partner's own shop and never touches
  a payment we process, so `_mirror_and_activate` short-circuits. The cap *is* the feature: without
  it, an offer discount is already open to every member.
- **Galleries are edited, not re-uploaded.** `POST /images/{id}/cover` and `POST /images/reorder`,
  with multi-file upload at creation (first = cover) so a partner is not forced to save, reopen and
  edit to add a second photo.
- **Partner identity**: `keywords`, `tiktok`/`youtube`/`whatsapp`, and per-partner `terms` shown
  with the offer at redeem time — the T&C is part of what is being promised, so it belongs next to
  the promise.
- Corrections in the same pass: a `<BackLink>` that walks history when there is history and falls
  back to a route when there is not; a legal footer (CGV/privacy/legal/contact) rendered outside
  any overridable email block and on the web shell; and the match notification naming the type
  (ami·e / pro / rencontre) — "vous avez un match" without saying which was the single most
  confusing message in the product.

**Consequences.** Migrations `d4e5f6a7b8cc` (keywords/socials/terms), `e5f6a7b8c9dd` (presale),
`57fcae47e6c5` (offer coupons). `EventSummary`/`EventDetail` gain `effective_price_cents` +
presale fields; `PromoCode.offer_id` and `PromoCodeRedemption.offer_redemption_id` extend the promo
domain to a non-Stripe path, which is the first time a promo exists without a mirrored coupon —
`validate_promo` is now the only place that knows the scoping rules for all three kinds.
**Still deferred at the time:** duplicating a content item (done, ADR-086), a partnership FAQ tab
(done, ADR-089), revenue-by-category reporting (done, ADR-087), Pennylane (dropped, ADR-089) and
unsubscribe-with-refund (ruled out — no refund, ADR-059/089).

## ADR-086: Duplicating a content item, and what a copy must never inherit

**Context.** Partners run the same evening every month and sell the same formula every season. With
no way to duplicate, keeping content current means re-typing the description, re-picking the
categories and re-uploading the photos — so in practice it stops being kept current. Nat asked for
it on both events and Services & Produits.

**Decision.** `POST /events/{id}/duplicate` and `POST /offers/{id}/duplicate` copy the *editorial*
work — title, description, venue, pricing (early-bird included), categories, occurrences, gallery —
into a new **draft**. What a copy never inherits is the interesting half:

- **`status` is always `draft`**, and `published_at` is null. A copy that inherited `published`
  would put unreviewed content in front of members with one click, straight past ADR-072.
- **No `moderation_note`, no review verdict.** A copy is judged on its own; carrying over an
  approval (or a rejection) would make review meaningless.
- **`is_featured` is dropped** — it is staff-privileged (ADR-048) and must not be reachable by
  duplicating a featured event.
- **`previous_slug` is not copied and the slug is fresh**: the old slug still belongs to the
  original, and already-shared links must keep resolving to it (ADR-078).
- **`source_type` becomes `manual` and `source_url` is dropped.** A duplicate is hand-made from now
  on; claiming a source URL it does not answer to would corrupt the ingestion dedup signal (ADR-036).
- **Check-in codes are regenerated**, never shared between two events.
- **Occurrences come along**, because an event must have ≥1 (ADR-031) — the copy is usually made to
  move them.

Image rows point at the same stored objects; `delete_image` only drops the row, so tidying a copy
never empties the original's gallery. The `(copie)` suffix is written **client-side** and sent as
`title`: the server has no locale for the caller, and a French suffix on an English partner's copy
is exactly the kind of half-translated string ADR-083 exists to prevent.

**Consequences.** No migration. `DuplicateRequest` is shared by both routes. Authorization reuses
`authorize_event_edit` / `authorize_offer_edit`, so a partner can only copy their own content and a
copy lands in the same city as its source.

## ADR-087: Revenue ventilated by category, partner and month

**Context.** The back-office could answer "how much did *this* event make" (per-occurrence list,
ADR-055) and "how much in total" (the summary card). It could not answer the question Nat actually
asks before deciding what to programme next: **which kind of event, which partner, and which month
makes money.** Reading it off the per-occurrence list means adding up 50 rows by hand.

**Decision.** One endpoint, `GET /admin/payments/breakdown?by=category|partner|month`, with an
optional `since`/`until` window, returning `{key, label, orders_paid, gross_cents, refunded_cents,
net_cents}`. Three rules that matter more than the shape:

- **Group on the primary category only.** An event carries several categories; summing revenue once
  per category would make the ventilation total *more* than what was actually charged — a report
  that does not add up is worse than no report.
- **Gross counts everything ever charged, refunds are netted, never erased.** An event that sold and
  then refunded is a different fact from an event that never sold, and only the first tells you the
  programming worked and the date failed.
- **A partnerless event is a NewHere line** (`key = "newhere"`), not a null bucket — first-party
  content is a publisher like any other (ADR-048).

One grouped SQL query, not a per-row loop: a ventilation is only useful if it covers everything, and
the per-occurrence list already exists for the detail. Months sort chronologically; category and
partner sort by net revenue, because those two are rankings.

**Consequences.** No migration — `event_orders` already carries what is needed. `RevenueBreakdownRow`
added; the admin Payments screen gains a "Ventilation" tab with the grouping switch, a date window
and a period total. Subscription revenue is deliberately **not** in this breakdown: it is not
attributable to a category or a partner, and mixing the two would produce a number nobody can act on.

## ADR-088: Refunds actually move money, and only NewHere can issue one

**Context.** Since ADR-073, cancelling an occurrence or archiving an event flipped its paid orders
to `refunded` and produced a named recap (ADR-076) for an operator to action **by hand** in the
Stripe dashboard. So `event_orders.status = 'refunded'` meant "someone ought to refund this", while
Stripe still said paid. That is a database that lies, and the mismatch is invisible: nothing in the
product can tell a refunded-and-paid-back order from a refunded-and-forgotten one. Nat asked for a
refund button; the button is the small half of the problem.

**Decision.** `refund_payment()` joins the payment-provider port (stub returns a fake id; Stripe
calls `Refund.create` **against the PaymentIntent**, since the Checkout Session stops being a handle
once paid). `services/refunds.py` is the only caller, with three rules:

- **Issue first, mark second.** A provider error leaves the order `paid` — the truth — and returns
  the error. Marking an order refunded that was never refunded is the one state nobody can detect
  later, so it must be impossible by construction.
- **A sweep never aborts on one failure.** Cancelling an occurrence refunds each order
  independently and returns per-order outcomes; one refused card must not leave the other twenty
  attendees uncancelled.
- **Idempotent by status.** An already-refunded order is a no-op, so a retried sweep or a
  double-clicked button cannot refund twice.

`POST /admin/orders/{id}/refund` is **admin-only**, deliberately: the money sits on NewHere's Stripe
account, and a partner issuing refunds against it would be spending someone else's balance. A
partner asks; NewHere refunds. Refunding also **cancels the admission** — a refunded ticket still
holding a seat would keep someone else out of a sold-out date.

**Consequences.** Migration `1ccfc40d6f63` adds `event_orders.stripe_refund_id` + `refunded_at`,
both surfaced on `AdminEventOrder` so the refund list shows the provider's reference instead of the
PaymentIntent once done. The occurrence-cancel / archive path now really refunds, which changes what
`refunds` in its response means: it is an outcome list, not a to-do list. New error `refund_failed`
(502). **Not covered, and now settled:** subscription refunds. ADR-059 is explicit that cancelling
a subscription gives access until the period end with no refund, and the client confirmed that rule
(2026-08-18) — "désabonnement avec remboursement automatique" is closed as won't-do, not deferred.

## ADR-089: Editorial pages are Markdown files in the repo, rendered by a 150-line renderer

**Context.** Nat asked for a **"Notre partenariat"** tab on the partner surface — the page a
partner reads to understand the deal. The content does not exist yet, which is exactly why the tab
kept being deferred: shipping the screen and shipping the text were tangled together. Two smaller
rulings landed in the same conversation and belong here so the brain stops carrying them as open:
**Pennylane is dropped** (no invoicing integration), and **unsubscribing gives no refund** — which
confirms ADR-059 rather than changing it, and closes the "remboursement automatique" ask.

**Decision.**

- **The page's content is three Markdown files in the repo** — `src/content/partnership.{fr,en,es}.md`
  — imported with Vite's `?raw` and rendered at build time. Dropping in the final FAQ is editing a
  `.md` file; no code change, no deploy of a feature, no CMS to build for one page. The files ship
  with a placeholder that says it is one, and an authoring header (in an HTML comment, stripped
  before rendering) documenting the supported syntax.
- **Long-form content is not the message catalogue.** ADR-083's dictionary is right for UI strings —
  one key, three languages, a missing one is a compile error — and wrong for two pages of prose:
  nobody writes a FAQ inside a TypeScript object literal. Prose gets one file per locale; a frontend
  test asserts all three actually render headings, so a locale cannot silently rot into an empty
  page.
- **A ~150-line renderer instead of a dependency.** The only Markdown this app renders is Markdown
  we ship, so the two things a parser library buys — exhaustive CommonMark coverage and
  hostile-input hardening — buy nothing, while costing a dependency on the partner bundle. The
  subset is headings, paragraphs, lists, blockquote, rule, bold/italic/code and links; anything else
  renders as literal text, so an author sees a visible oddity instead of silently swallowed content.
  It emits **React elements, never `dangerouslySetInnerHTML`**, and only `http(s):`/`mailto:` links
  survive — a `javascript:` href stays plain text. If a page ever needs tables or embedded HTML,
  that is the moment to reach for a real parser, and this ADR is what to revisit.

**Consequences.** No API, no migration, no backend change — so **no `@pytest.mark.story` test**:
the hard rule in `CLAUDE.md` covers features that reach the API, and there is nothing here to drive
through it. Coverage is `src/lib/markdown.test.tsx`, which also asserts the XSS-shaped cases and
that all three locale files render. `PARTNER_NAV` gains the tab; `routes.ts` gains
`partner/partnership`. Pennylane is closed as **won't do** — accounting stays outside the product,
Stripe remains the record of what was charged and refunded (ADR-088).

## ADR-090: Beta — free tier, Premium-only member prices, intake questionnaire, site look

**Context.** NewHere is opening a **Beta** to test whether the app meets newcomers' needs. The brief:
testers sign up without a shared password; three plans are shown — **Gratuite** (the live one),
**Premium** and **Coaching** (both "bientôt disponible"); free testers get every current feature
*except* member prices, and the app should make the Premium saving visible; a questionnaire comes
before account creation so feedback can be tied to each tester's journey; the language is chosen
once at sign-up and changed only from the profile; members state where they are in their move and
pick which contact details their connections see; Discover matches Services & produits as well as
events; and the app takes the look of the public site newhere.fr.

**Decision.**

- **Free tier, not a new plan row.** `Settings.free_tier_enabled` (default **true**) makes
  `require_subscription` let every signed-in member through: "Gratuite" is simply *signed in, no
  active subscription*. **Premium = the existing paid subscription** (ADR-016/059 machinery
  unchanged). `false` restores the ADR-016 paywall, so this is a switch, not a rewrite; tests that
  exercise the paywall opt back in with the `paywall` fixture. `GET /account/subscription` gains
  `tier: free|premium`. Coaching has no backend yet — it is announced in the UI only.
- **Member prices are Premium-only, and shown to everyone.** Pricing already charged the member
  discount only to subscribers (`compute_ticket_amount`), so free testers pay the facial price with
  no change. Events now expose a server-computed `member_price_cents` (summary + detail) so the UI
  can show "X € en Premium · économisez Y €" without client-side pricing. On Services & produits, a
  **discount-only** offer is Premium (`requires_premium`, redeem → 402 `premium_required`); a
  **welcome gift** stays free — matching what newhere.fr promises the free plan.
- **Beta questionnaire** = `beta_survey_responses` (one row per user, free-form `answers` JSONB,
  `city_id` + `user_id` — RLS-ready). The form runs *before* sign-up (answers kept client-side),
  then `PUT /account/beta-survey` stores them; its passions seed `preferred_category_slugs` and its
  situation seeds the profile. Admins read them at `GET /admin/beta-surveys`. GDPR: exported with
  the account, deleted outright on anonymization. It is beta-only: removing it is dropping the
  module, routes and table.
- **Profile:** `user_profiles.arrival_situation` (`considering|planning|arrived`) and
  `user_profiles.shared_contact_channels` (subset of `email|phone|whatsapp|telegram|instagram`).
  The match reveal (`contact_of`) only returns shared, filled channels. Default = the pre-090
  behaviour (handles shared, email not), so nobody starts revealing more than before.
- **Language:** chosen as a sign-up step and written to `users.locale`; the per-event language
  toggle and the member account-menu switcher are removed — the profile's language card is the
  only place to change it (staff surfaces keep their switcher). Content translation (ADR-022) is
  unchanged.
- **Discover matches offers:** `GET /recommendations/offers`, same signals and rule as events
  (embeddings + reranker, never LLM-picked, ADR-028), over the member's own catalogue
  (`list_offers`: published, in-window, own city). Offers are few, so they are scored in-process,
  not via a Qdrant collection; past ~100 candidates, index them like events (ADR-006).
- **Look:** tokens in `app.css` re-pointed to newhere.fr — white + navy ink, **New Here blue
  #2A67B9** as brand *and* primary, grey-blue section surfaces, a `--premium` amber for Premium
  cues — and **Plus Jakarta Sans** (self-hosted via `@fontsource`, GDPR) for everything; `font-serif`
  now maps to its 800 display cut. This **supersedes ADR-063 "Boulevard"**; token names are
  unchanged, so no component changed to re-theme.
- **Staging wall:** the app router is no longer behind basic-auth (`basic_auth_app`, default
  false); Mailpit and Qdrant keep it — they hold real testers' data.

**Consequences.** ADR-016's "no free tier" is suspended for the Beta (flag-controlled). One
migration (`a90b1e7a5c01`). Story: `tests/stories/test_beta_journey.py` (5 stories) anchored on
08 "Beta (ADR-090)". Premium cannot be bought from the UI during the Beta (the checkout endpoint
still works for staff tests); opening it is a UI change on `PlansCard`.

## ADR-091: Arrival profile referential and A1 onboarding

**Context.** The « Parcours d'arrivée » spec (2026-11-30) defines two entry doors — A1 (direct
sign-up, guided onboarding) and B1/B3 (partner purchase, then activation and matching) — reading one
profile referential of 5 questions, never asked twice. ADR-090's `arrival_situation` was asked
directly; the spec computes it from the arrival date instead.

**Decision.**

- **Five columns on `user_profiles`, no onboarding table.** `arrival_month` (date, 1st of month),
  `situations`, `districts` (+ `districts_skipped`), `priority_needs` (≤3, unordered); Q4 languages
  reuses `spoken_languages`. The onboarding state is *derived*: answered = column filled (or Q3
  skipped); resume = first unanswered key. `answer_sources` records which door produced each answer;
  `onboarding_completed_at` is stamped once.
- **Stable slugs, labels in the UI.** Situations and needs are slugs localized by `useVocabulary()`;
  districts/communes are proper nouns, stored as displayed. Vocabulary lives in
  `services/onboarding.py`, served by `GET /profile/districts`.
- **Arrival status is computed** (`not_arrived | recent < 3 months | settled`) at read time, so it
  is always current — no monthly job. `arrival_situation` stays for the Beta questionnaire and is
  dropped with it.
- **The referential feeds recommendations** (needs and situations join the embedding query) and the
  « plan d'installation » reason (« Parce que vous arrivez en janvier »), still ranked by
  embeddings + reranker (ADR-028).
- **One endpoint per answer** (`PUT /profile/onboarding/{key}`), used by A1, B1 activation, B3
  matching and the profile page alike.

**Consequences.** The J+1/J+4 reminders (M2/M3) and the 3-month district confirmation key off
`onboarding_completed_at` / `arrival_month` and land with the notifications lot. Analytics events
`onboarding_question_answered|skipped` and `profile_completed` (door, delay) are emitted now.

## ADR-092: Passwordless sign-in, Google, 18+ consent, guest purchases follow the account

**Context.** The « Parcours d'arrivée » spec (2026-11-30) replaces email + password with a magic
link + 6-digit code and Sign in with Google, forbids the app to minors (mandatory 18+ declaration on
every account-creating screen), wants one account per verified email whatever the method, and wants
guest purchases (porte B) to follow the buyer into their account — automatically when the email
matches, manually (« Je ne trouve pas mon billet ») when it doesn't.

**Decision.**

- **GoTrue does the auth, as before (ADR-039).** `signInWithOtp` sends **one email carrying both the
  link and the code** (custom template served by the SPA at `/auth-templates/magic-link.html`,
  localized on the `locale` user-metadata): `MAILER_OTP_LENGTH=6`, `MAILER_OTP_EXP=900`,
  `SMTP_MAX_FREQUENCY=30s`. The code covers links opened on another device or in a mail app's
  in-app browser. Google = GoTrue's external provider, `email profile` scopes, off until
  `GOOGLE_CLIENT_ID/SECRET` are set (`VITE_GOOGLE_AUTH_ENABLED`).
- **One account per email = GoTrue's identity linking.** GoTrue keys `auth.users` on the email and
  links a Google identity with the same verified address to the existing user, so `auth_user_id`
  — and our `public.users` row — stays the same. No merge logic in FastAPI.
- **The consent gate is server-side, at creation only.** `POST /auth/sync` creates the account only
  with `adult_confirmed` + `terms_accepted` (else `403 adult_confirmation_required`, nothing
  created) and stamps `users.adult_confirmed_at`/`terms_accepted_at`. The SPA parks the consent in
  localStorage before the GoTrue round-trip and sends it with the first sync; when it is missing
  (link opened elsewhere) the app shows the consent form again. Existing accounts are never
  blocked; pre-092 accounts keep null timestamps.
- **Guest purchases follow the email.** At creation, every unowned `event_participants` /
  `event_orders` row with that email (case-insensitive) gets the new `user_id`, skipping an
  occurrence the member already holds. « Je ne trouve pas mon billet » does the same for another
  email after a 6-digit code mailed there (`purchase_link_codes`: HMAC-hashed, 15 min, single use,
  5 attempts, 30 s between sends; same answer whether purchases exist, so nothing can be probed).
- **Password stays for existing accounts** (collapsed on /login, with a nudge to the link); it is
  gone from every sign-up screen. Partner invitations keep their password form but now carry the
  18+/CGU boxes too.

**Consequences.** Linking the guest's Stripe customer to the account waits for porte B (lot 3): guest
checkout doesn't create a Stripe customer today. GoTrue limits code *verification* by IP rate limit,
not per code, so the « 5 tentatives » rule is enforced by the app for sign-in codes and by the
server for purchase-link codes. `signup_completed` (method) and `purchase_linked` (source) are
tracked.



## ADR-093: Porte B — partner link, guest purchase, one-click activation

**Context.** The « Parcours d'arrivée » spec (2026-11-30), porte B: a partner shares a public link
carrying its tracking code (`ref`); the visitor buys without an account (first name, email, 18+,
CGV), then is offered to activate their space in one click; at least 25 % of guest buyers should
activate. The public surface (ADR-017/077) and guest orders already existed; ADR-092 attaches
guest purchases to the account by email.

**Decision.**

- **Partner tracking code.** `partners.ref_code` (8 hex chars, unique, backfilled). The SPA keeps
  `?ref=` in sessionStorage for the browsing session and sends it with the purchase; an unknown code
  is ignored (a typo never blocks a sale). The partner lands on `event_orders.ref_partner_id` /
  `event_participants.ref_partner_id`, then on `users.referral_partner_id` when the account is
  created — **first partner wins, never overwritten** (the basis for the affiliation lot).
- **Guest consent on the purchase.** Public register/checkout require `adult_confirmed` +
  `terms_accepted` (CGV) — else `403 adult_confirmation_required` — and store both timestamps plus
  the buyer's `locale` on the order/participant.
- **Activation without re-ticking.** `/auth/sync` creating an account accepts the 18+ + CGV ticked
  on a guest purchase with the same email instead of the sign-up boxes. `activation_step`
  (B-3 | M4 | M5 | B-5 | B-6) feeds `account_activated`. The SPA's `/activate?email=&lang=&step=`
  prefills the email (magic link + code, Google below), then runs the A1 screens for **Q1 + Q5
  only** (`/app/onboarding?only=arrival_month,priority_needs`, source `activation_b1`), skipping
  what is already answered.
- **Known email → existing account.** A guest purchase made with an account's email is attached to
  that account at payment (free: at registration), unless it already holds a seat.
- **Return from Stripe** goes back to the public page (`?checkout=success&order=` /
  `?checkout=cancelled`), not to `/app`. `GET /public/orders/{id}` gives the B-3 confirmation —
  the order UUID is the bearer (unguessable), which is why it may return the buyer's own email to
  prefill the activation. A refused/cancelled payment refills the form from sessionStorage.
- **Co-branded page.** `PublicEventDetail` carries `partner_name`/`partner_logo_url` and per
  occurrence `participant_count`; the page shows the partner first with « Réservation via New Here ».
- **Waitlist.** `event_waitlist` (occurrence, email, locale, ref; unique per occurrence+email) via
  `POST /public/occurrences/{id}/waitlist`.
- **M4.** The guest confirmation email is localized (fr/en/es), titled « Votre billet pour [X] », and
  carries the « Activez votre espace en 1 clic » block; free guest registrations now get it too.
- Analytics: `partner_page_viewed`, `guest_checkout_started`, `guest_purchase_completed`,
  `account_activated`, `signup_completed{door}`, `waitlist_joined`.

**Not in this ADR.** Stripe Connect payouts and the partner commission (affiliation lot); the
waitlist notification when a seat frees up; M5 (J-1) and the B3 matching messages (reminders lot);
services/products « Commander » (offers have no in-app checkout yet); attaching a Stripe Customer —
guest Checkout creates none today. Whether CGV acceptance at purchase may stand for the CGU of the
account is a legal question (`question-to-newhere.md`).

## ADR-094: Arrival-journey reminders (M2–M7) and the remaining journey analytics

**Context.** The « Parcours d'arrivée » spec lists seven automatic messages. M1 is GoTrue's sign-in
email (ADR-092), M4 the guest ticket confirmation (ADR-093), M7 the post-event match prompt
(ADR-050). M2, M3 (onboarding J+1/J+4), M5 (guest not activated, J-1) and M6 (J-3, ≥ 6
participants, « Activer le matching ») were missing, as was telling the porte B waitlist that a
seat freed up. Rules: message language = the one chosen at sign-up or purchase; **at most one
message per person per day, the one closest to its event first**; each stops once its action is
done.

**Decision.**

- **One sweep, `POST /internal/journey-reminders/run`**, pinged hourly 09:00–20:00 by the deploy
  timers. It collects every due message, drops those already in `journey_messages` (code, recipient,
  occurrence), sorts by priority (waitlist > M5 > M6 > M3 > M2, then nearest event) and sends one per
  recipient per rolling 24 h; the others wait for a later run.
- **Windows, not open-ended scans.** M2 = account created 24–48 h ago, M3 = 4–5 days ago, A1 not
  completed, porte A only (an account with an `activation_b1` answer is skipped). Older accounts
  are never swept up at deploy. M5 = occurrence starting within 36 h, guest admission whose email
  still has no account. M6 = occurrence starting within 3 days with ≥ 6 registered participants, to
  those with matching off (members → event page; guests → `/activate?step=B-5`). Waitlist = free
  seats on a scheduled future occurrence, oldest entries first, `notified_at` stamped.
- **Service vs preference.** M2, M3, M5 and the waitlist alert are service messages: sent by email
  whatever the notification opt-ins. M6 for a member goes through the notification layer
  (`journey_reminder` type, opt-ins respected). Template `journey_reminder` (title, line, button),
  copy in fr/en/es in `services/journey_reminders.py`.
- **Analytics.** Added `landing_viewed` (sign-up screen: locale, `utm_source`/`ref`),
  `matching_enabled` (turning matching on: occurrence, participant count), `notification_optin`
  (a channel turned on), `journey_message_sent{code}`.

**Not in this ADR.** WhatsApp for M5–M7 (email only until a Twilio template is approved, ADR-007);
an unsubscribe link for guests' M6 (no preferences row) — to settle with the GDPR qualification the
spec already flags.

## ADR-095: B3 matching form (interests, languages, context) and explicit matching consent

**Context.** The « Parcours d'arrivée » spec (B-5) turns matching into a lever for completing the
profile: at J-3, « [X] personnes participent. Activez le matching » with 3 fields — interests,
languages, context (amical or professionnel). Languages feed Q4 of the arrival referential
(ADR-091); the other two are stored apart. GDPR section: the matching consent is **explicit and
distinct** at activation, and contact details are shared only on reciprocity (unchanged).

**Decision.**

- `POST /occurrences/{id}/matchable` keeps `opt_in` and accepts the B-5 form on turn-on:
  `interests[]`, `languages[]`, `context` (`friend` | `pro` | `both`), `consent`.
- `user_profiles` gains `match_context` and `matching_consent_at`. The first turn-on without
  `consent: true` is refused (`matching_consent_required`, 422); afterwards the consent is not
  asked again. Turning matching off never needs it.
- Interests go to `user_profiles.interests` (existing, embedding-only). Languages go through the
  onboarding `answer()` with source `matching_b3`, so A1 never asks Q4 again and the progress is
  recomputed.
- `GET /profile/matching` returns what is already known; the frontend dialog (event page and
  « Mes événements ») is prefilled and hides the consent box once given.
- M7 / B-6 stays the post-event match prompt (ADR-050), sent J+1 via the notification layer.

**Open.** The spec reserves B-6 to activated accounts, while ADR-024 still lets anonymous
participants match through a magic link; and guests can still tick `match_opt_in` at purchase
without the distinct consent. Both kept as-is pending the product/GDPR answer.

## ADR-096: Matching for accounts only, guest matching consent, M6 unsubscribe, CGV link

**Context.** Product answers to ADR-095's open points (2026-12-03): « Il ne devrait pas y avoir de
participants sans comptes » in matching; yes to the distinct matching consent at purchase; an
unsubscribe link in M6; the CGV live at https://www.newhere.fr/cgv.html. WhatsApp for M5–M7 is
postponed.

**Decision.**

- **Matching is for accounts only.** Supersedes the anonymous side of ADR-024: match lists only
  show participants with an account, legacy match-only tokens of guests no longer open, and the
  J+1 prompt (M7 / B-6) sends a guest « Vos mises en relation vous attendent » with a link to
  `/activate?step=B-6`. Once the account exists, the admission follows it (ADR-092) and the guest
  appears in the list.
- **Guest matching consent.** On the public register/checkout, `match_opt_in` needs
  `matching_consent: true` (else 422 `matching_consent_required`); the form shows the box only when
  matching is ticked. At activation, an attached matchable admission carries the consent over to
  `user_profiles.matching_consent_at`.
- **M6 unsubscribe.** Every M6 carries a signed one-click link (`/unsubscribe?email&t`, HMAC on the
  email). The page confirms with a button (`POST /public/journey-unsubscribe`), so link scanners
  never unsubscribe anyone. The opt-out is a `journey_messages` row `M6_OPTOUT` and the M6
  collector skips it. No account needed.
- **CGV.** The sale consent box links to the CGV (`VITE_TERMS_URL`, default
  https://www.newhere.fr/cgv.html); the footer uses the same address.

**Open.** A member registering from the app with `match_opt_in` still skips the B-5 form; the
app's own switch now goes through it.

## ADR-097: Auto-height for the embedded iframes

**Context.** The two public lists and the per-event page (ADR-017/077/093) are embedded on the
WordPress site with a fixed iframe height: either an inner scrollbar or a blank band, and the
height changes with filters, pages and the purchase form.

**Decision.** Inside an iframe, the public pages post `{type: "newhere:height", height}` to the
host whenever their `<main>` resizes (`useEmbedAutoHeight`, ResizeObserver; content height, not
viewport, so the frame can shrink too). The host page includes `/public/embed.js` once; it resizes
the iframe whose window sent the message, only if the message origin matches that iframe's `src`.
The script sits under `/public` so it passes the staging basicAuth bypass (ADR-077). Without the
script the iframes behave as before (fixed height).

## ADR-098: « Profiter de l'offre » on the public offers iframe

**Context.** The offers iframe (ADR-077) showed partner perks with the member price but no action
for a visitor: only affiliate offers had a « Y aller » link. Services and products are not sold by
New Here (sale/affiliation is lot 6, pending legal), so the visitor's only path is to join.

**Decision.** Every non-affiliate offer card gets « Profiter de l'offre », opening
`/register?utm_source=iframe_offers&offer=<id>` in a new tab (signing in inside an iframe is
unreliable: third-party cookies, Google). Tracked as `offer_signup_clicked`; the sign-up's existing
`utm_source` capture attributes the account to the iframe. After sign-up the member follows the A1
onboarding, then finds the offer in « Offres ». Affiliate offers keep their « Y aller » link.

**Deferred.** Landing straight on the offer after onboarding.

## ADR-099: Real email delivery through Brevo

**Context.** Every environment sent email to Mailpit (`NOTIFICATION_TRANSPORT=dev_email`): ticket
confirmations, journey reminders and sign-in links were captured, never delivered. The `real`
transport was a `NotImplementedError` stub.

**Decision.**

- **App emails** (MJML, ADR-040) go through Brevo's transactional API (`POST /v3/smtp/email`) when
  `NOTIFICATION_TRANSPORT=real`, with `BREVO_API_KEY` and a sender validated in Brevo
  (`MAIL_FROM_EMAIL`). A refusal is logged and recorded as a `failed` delivery, never raised.
  WhatsApp/push are `skipped` until Twilio is built — no longer simulated as email.
- **Sign-in emails** (GoTrue magic link + code, ADR-092) use Brevo's SMTP relay
  (`smtp-relay.brevo.com:587`) — this needs Brevo's SMTP login and SMTP key, distinct from the API
  key.
- Everything is driven from the vault: without `brevo_api_key` the deployment stays on Mailpit;
  without `brevo_smtp_key` sign-in emails stay on Mailpit.

**Consequence.** On staging with Brevo on, tests send real emails to real addresses.

## ADR-100: Public events in date order; embeds follow the site's language

**Context.** Client feedback (2026-12-14): the events iframe should list events from the soonest to
the latest, and both iframes should follow the language chosen on the New Here site (a static HTML site).

**Decision.**

- `GET /public/events` is ordered by each event's **next scheduled date**, ascending (then newest
  first on a tie). It replaces « featured first, then newest ».
- `GET /public/events`, `/public/events/{slug}` and `/public/offers` accept `lang=fr|en|es` and
  return title/description through the existing content translations (ADR-022), source text as
  fallback. Another value is a 422.
- The embed pages read `?lang=` from their own URL, switch the interface to it before painting,
  send it to the API and keep it when going from the list to an event.
- `/public/embed.js` adds `lang=` from the host page's `<html lang>` (one HTML page per
  language on newhere.fr) to every New Here iframe that has none, so one snippet works on every language version of
  the site. An explicit `lang=` in the iframe URL always wins.


## ADR-101: Client batch 2026-12-14 — onboarding « Autre », keywords, partner removal, event emails

**Context.** Client feedback (2026-12-14), lots A and B of the batch (the payment / booking /
legal lots come later).

**Decision.**

- **Onboarding.** Q1 asks month and year in two selects (same 24-back / 12-ahead window). Q2 gains
  `retired` and `other`; Q5 already had `other`. Choosing `other` requires a free-text precision
  (`other_text` on `PUT /profile/onboarding/{key}`, 200 chars max, error
  `onboarding_other_text_required`), stored on `user_profiles.situation_other` /
  `priority_needs_other` and cleared when `other` is unticked. The precisions feed the
  recommendation interests. Each answer chip shows an emoji (UI only).
- **Wording.** The `local_promotion` offer type is labelled « Service / produit New Here » / « New
  Here service / product » / « Servicio / producto New Here » (wire value unchanged). Partners no
  longer create coupons on the New Here subscription: their coupons are on their own events and
  services (incl. a subscription to their service).
- **Categories.** `walks` (Balades) and `hikes` (Randonnées) join the taxonomy (data migration).
  Organisers add free **keywords** on an event (`tags`, existing column, ADR-019 split kept):
  trimmed, lower-cased, `#` dropped, deduplicated, 10 × 30 chars max; shown as `#tags` on the event.
- **Partner removal.** `DELETE /admin/partners/{id}` (admin only): every event/offer goes the
  ADR-073 way (deleted if untouched, else archived + refunds), coupons disabled or deleted,
  invitations deleted, team memberships removed. The partner row is hard-deleted when nothing
  references it; otherwise it is kept as `status='deleted'`, hidden from every list and lookup, so
  orders/participants/attribution stay readable (ADR-015 spirit). Deleting/archiving any event or
  offer was already possible for admins (ADR-073).
- **Event emails** (`services/event_emails.py`).
  - Every admission — including a member's free registration, which used to send nothing — gets the
    full recap: unique entry code (now on free admissions too) + its **QR image** (PNG served by
    `GET /public/tickets/{code}/qr.png`, hand-written PNG, no imaging dependency; it encodes only the
    code), date/time in the city timezone, exact address + map link, the event description as
    « informations importantes », the partner's terms as conditions, and the organiser's contact
    (partner public contact, ADR-084; New Here's `NEWHERE_CONTACT_EMAIL` for first-party events).
  - Each registration is emailed to the organiser (partner contact email, else its team's emails;
    New Here's contact for first-party events) with what the person entered.
  - **D-1 recap**: `POST /internal/organiser-recaps/run`, hourly 07–21h, sends each organiser the
    list of registered people (name, email, entry code, access) once per occurrence as soon as it
    starts within 24 h, deduplicated in `journey_messages` (code `ORG_RECAP`). Scraped events are
    skipped (ADR-036).
  - `API_PUBLIC_URL` (new setting) builds the QR image link.


## ADR-102: The offer wizard — one five-step path for every kind of offer, partners and admins

**Context.** Client spec « création d'offre partenaire » + mock-up (2026-12-14): very different
partners (associations, micro-entrepreneurs, companies, City Connectors) must publish very
different offers (event, class, service, product, deal) through one short path, first offer in
under 10 minutes on mobile. The same model applies to the admin account. Lot C also asked for
several named tariffs per event and an indicative price range.

**Decision.**

- **One wizard, existing tables.** Five steps — Type → Essentiel → Prix → Détails → Publier — with
  only the fields the kind needs and a live preview. `event` and `course` become an **Event** (a
  course's N weekly sessions are its occurrences, ADR-031); `service`, `product`, `deal` become an
  **Offer**. No new "offer" super-entity: registration, check-in, matching, moderation and the
  public embeds keep working unchanged. New columns on both: `kind`, `payment_mode`
  (`free|app|onsite`), `vat_rate` (null = the partner's regime), `attested_at`, `details` (JSONB,
  kind-specific: course level/sessions/language, service mode/duration, product variants/delivery,
  deal conditions). Offers gain `price_max_cents` (indicative range).
- **Profile fills the rest.** `partners.legal_form` and `partners.vat_regime`
  (`assujetti|franchise|exonere`) are entered once on the profile; the address, languages, contact
  and VAT regime prefill every offer. A per-offer VAT override is a deliberate action.
- **Server-side drafts.** `offer_drafts` stores the wizard's JSON `state` (autosaved, debounced),
  so a draft resumes on any device; `?draft=<id>` in the URL. Submit validates only the essentials
  (type, title, price when paid, date + category for events, attestation) and records the result.
  « Dupliquer » copies into a new draft (« (copie) », dates emptied, attestation again).
- **Review unchanged (ADR-072).** A partner's submission is `pending_review`; an admin's is
  published. Admins use the same wizard at `/admin/create`, for New Here (no partner) or on a
  partner's behalf.
- **Named tariffs.** `event_tariffs (name, price_cents, starts_at, ends_at)`: the buyer pays the
  cheapest tariff open now, else the standard price; supersedes the single early-bird when present.
  The open tariff's name is shown on the event.
- **Commission** is configuration (`COMMISSION_RATE_PCT=15`, `COMMISSION_VAT_PCT=20`), shown in the
  price step as client price / commission TTC / amount received.
- **Writing aid + translation** reuse the LLM port (ADR-028): `describe_offer` (new) and
  `translate`; the partner always reviews. Reviewed EN/ES descriptions are stored as human
  translations (ADR-022).
- **UI.** The wizard is a controlled component (exception to the uncontrolled-form rule, ADR-062):
  the live preview and the autosave need every keystroke. It follows the New Here design tokens
  (ADR-090), not the mock-up's Poppins/Google Fonts (fonts stay self-hosted).

**Not yet.** « Payant dans l'app » for a service/product/deal is stored but not purchasable until
Stripe Connect (lot D): events keep the current checkout until then. The spec's open points —
receipts/invoicing mandate, DAC7 fields — belong to lot D. The rest of lot C (partner PDF
documents, CGV/CGU versioning, CSV/PDF exports) is a separate step.


## ADR-103: Versioned CGU/CGV with proof of acceptance, partner PDFs, CSV/PDF exports

**Context.** Client batch 2026-12-14, end of lot C: version the CGV/CGU (the payment model is about
to change, lot D), let partners attach their own CGV / image-rights PDFs — per event when the
standard ones do not fit — and export data as CSV or PDF for admins and partners.

**Decision.**

- **Legal versions.** `legal_documents (kind cgu|cgv|privacy, version, title, url, summary,
  requires_reacceptance)`: the current version of a kind is its latest. Admins publish from
  « Documents légaux » (a link to the newhere.fr page or an uploaded PDF). The migration seeds v1 of
  CGU and CGV with today's page. The footer reads the current URLs (`GET /public/legal`).
- **Proof of acceptance.** `legal_acceptances (document_id, user_id | email, context)` records which
  version was accepted: at sign-up (`signup`), at a guest purchase / registration (`guest`, by
  email) and on re-acceptance (`reaccept`). A version flagged `requires_reacceptance` appears in
  `GET /me → pending_legal` for members who joined before it; a blocking dialog on every surface
  asks them to accept (`POST /legal/accept`). Append-only.
- **Partner documents.** `partner_documents (partner_id, event_id?, offer_id?, kind cgv |
  image_rights | other, title, url)`, PDF only, managed from the partner profile (defaults) and the
  event edit dialog (event-specific). On an event, the event's own documents replace the defaults
  of the same kind; they are listed on the event (app + public page) and linked in the
  confirmation email.
- **Exports.** `GET /exports/{dataset}?format=csv|pdf[&partner_id=]`. Admin datasets: members,
  partners, events, participants, orders, offers, redemptions (their cities). Partner datasets:
  events, participants, offers, redemptions (their own, membership checked). CSV = UTF-8 BOM + `;`
  (Excel FR), formula-like cells neutralized. PDF = hand-written landscape table (Helvetica,
  WinAnsi), no new dependency. Every export is audit-logged (personal data, ADR-015).

**Not covered.** The texts themselves (new CGV/CGU for Stripe Connect) come from New Here's lawyer;
partner documents on offers are stored and returned but only events show them for now.

## ADR-104: Default commission 10 % HT, Stripe fees borne by the partner

- **Date:** 2026-12-14 · **Status:** Accepted (client decision)
- **Context:** Lot D (Stripe Connect, direct charges) needs a default commission rate. The wizard shipped with 15 % (ADR-102) as a placeholder.
- **Decision:** The default commission is **10 % of the HT amount** (HT = TTC for a partner not subject to VAT), on the condition that **the partner bears the Stripe fees** generated by their sales (direct charges: fees land on the connected account; NewHere does not absorb them). `COMMISSION_RATE_PCT` defaults to 10; the rate stays configurable and will become per-partner / per-offer-kind in lot D.
- **Consequences:** A refund returns the commission pro rata (`refund_application_fee`), Stripe fees stay with the partner (payments spec §4.4, §4.8). When NewHere bears the Stripe fees instead (a per-partner option), the commission is **15 %** (`COMMISSION_RATE_NEWHERE_FEES_PCT`). Commission invoices from NewHere to the partner are a **monthly recap per partner** (one continuous NewHere sequence, credit notes for returned commission). Partner funds are paid out **7 days after the event took place** (manual/delayed payouts, `PAYOUT_DELAY_DAYS`). The partner contract must state the fee rule.

## ADR-105: Partner Stripe Connect onboarding (Express) — lot D1

- **Date:** 2026-12-14 · **Status:** Accepted (stub-tested; real mode waits for Connect approval on the NewHere Stripe account)
- **Context:** Payments spec (14/12/2026): partner sales are paid directly to the partner (direct charges), NewHere takes its commission (ADR-104). A partner first needs a Stripe account that can take payments.
- **Decision:**
  - Each partner gets a Stripe **Express** account (country FR, `card_payments` + `transfers`, **manual payouts** so funds can be released 7 days after the event). Created once by the server, on demand, from `/partner/payments`; the partner fills Stripe's hosted onboarding (Account Link) and comes back to `/partner/payments?stripe=return|refresh`.
  - `partners` mirrors `stripe_account_id`, `charges_enabled`, `payouts_enabled`, `details_submitted`, `disabled_reason`; status = none / pending / active / restricted. Updated by the **Connect webhook** `POST /webhooks/stripe/connect` (`account.updated`, own secret `STRIPE_CONNECT_WEBHOOK_SECRET`; replay-safe since it only sets flags) and by a manual refresh on return.
  - Commission terms per partner: `stripe_fees_payer` (`partner` → 10 %, `newhere` → 15 %, ADR-104) and an optional `commission_rate_pct` override, set by an admin via `PUT /admin/partners/{id}/payment-terms` (audited).
  - Gate: with `STRIPE_CONNECT_REQUIRED=true`, an admin can't approve a paid (in-app payment) partner event until the partner is active (`409 partner_payments_not_ready`). Off by default until D2 routes partner payments to their account, so existing paid events keep working.
  - Stub provider: fake `acct_stub_*`, the onboarding link returns straight to the app, the account reads as active.
- **Consequences:** Real mode needs Connect enabled on the NewHere Stripe account (pending identity check) and a Connect webhook endpoint in the Stripe dashboard. Admin UI for the fee terms is not built yet (API only). D2 uses `commission_rate()` and `stripe_account_id` for direct charges.

## ADR-106: Partner ticket sales as Stripe destination charges — lot D2

- **Date:** 2026-12-16 · **Status:** Accepted (mock-tested; client chose this option after Stripe refused direct charges)
- **Context:** Lot D1 (ADR-105) gives partners a Stripe Express account; their sales still landed on NewHere's account with no commission. The payments spec asked for **direct charges** (ADR-104), but Stripe refuses them for new platforms using Express accounts ("Creating direct charges with type=express or type=custom is not supported for new platforms"), observed on the sandbox on 2026-12-16.
- **Decision:**
  - A ticket for an event whose partner can take payments (`stripe_charges_enabled`) is a **destination charge**: the Checkout Session lives on NewHere's account with `payment_intent_data.transfer_data.destination` = the partner's account, `on_behalf_of` = the partner (merchant of record), and `application_fee_amount` = what NewHere keeps. First-party events and partners not yet active stay on NewHere's account alone, so no paid event breaks while partners onboard.
  - Application fee = commission (the partner's rate from `commission_rate()` × the **HT** amount paid, HT = TTC unless the event carries an explicit `vat_rate` 20 / 10 / 5.5) **plus an estimate of the Stripe fee** (`STRIPE_FEE_ESTIMATE_PCT` 2 % + `STRIPE_FEE_ESTIMATE_FIXED_CENTS` 25 — a flat payment-fee rate chosen by the client on 2026-12-16: it slightly exceeds the EU card rate 1.5 % + 0.25 € and partly covers non-EU and business cards; the partner contract must state it as a flat payment fee, not the actual Stripe fees) when the partner bears the fees (`stripe_fees_payer = partner`, ADR-104) — on a destination charge Stripe debits its fees from NewHere. When NewHere bears the fees, no estimate is added (15 % commission). Capped at the amount paid.
  - Promo coupons and Tax Rates keep working as before (they are NewHere-account objects, and the charge is on NewHere's account).
  - `event_orders` records `stripe_account_id` and `application_fee_cents`. Refunds use `reverse_transfer` + `refund_application_fee` (partner's share taken back and NewHere's fee returned, pro rata).
  - `checkout.session.completed` arrives on the platform endpoint (`/webhooks/stripe`) as for any platform payment. The Connect endpoint also forwards it to the same handler, harmlessly.
- **Consequences:** The Stripe-fee surcharge is an estimate (exact fees vary with card origin/type); NewHere absorbs or keeps the difference. A promo on a partner sale reduces the amount paid and so the partner's share (open question: who funds NewHere promos on partner events). An event with no explicit VAT rate from a VAT-registered partner is commissioned on TTC (open question). Payout release 7 days after the event (`PAYOUT_DELAY_DAYS`) and the monthly commission invoices are not built yet (next lot). Supersedes the "direct charges" wording of ADR-104/105.

## ADR-107: Who bears commission and fees when a partner sale is refunded

- **Date:** 2026-12-16 · **Status:** Accepted (client decision)
- **Context:** ADR-104 said a refund returns NewHere's commission pro rata. With destination charges (ADR-106) Stripe keeps its processing fee on a refund, so returning NewHere's whole application fee left NewHere paying the Stripe fee — against the rule that the partner bears the fees.
- **Decision:** The buyer is always refunded in full and the partner's share is always taken back (`reverse_transfer`). NewHere's application fee (commission + flat payment fee) depends on **who caused the refund**:
  - **The partner** — it archived its own paid event, or an admin acted at its request (`partner_caused: true` on `POST /occurrences/{id}/cancel` and `POST /admin/orders/{id}/refund`, the « À la demande du partenaire » box in the back-office): NewHere **keeps** its fee (`refund_application_fee=false`); the partner bears commission and fees.
  - **NewHere** (default for admin actions): NewHere **gives its fee back** (`refund_application_fee=true`) and absorbs the Stripe fee.
  - `event_orders.application_fee_kept` records which applied; the audit entry carries `partner_caused`.
- **Consequences:** Supersedes the refund clause of ADR-104. The partner contract must state that commission and payment fees stay due when the partner cancels. A partner whose Stripe balance can't cover the reversal goes negative; NewHere, as the Express platform, is liable to Stripe for it (mitigated by payouts held until 7 days after the event). Monthly commission invoices issue no credit note when the fee was kept.

## ADR-108: Partner payouts 7 days after the event — lot D3

- **Date:** 2026-12-16 · **Status:** Accepted (mock-tested; balance read checked on the sandbox)
- **Context:** ADR-104 pays partner funds out 7 days after the event; ADR-105 put Express accounts on manual payouts; with destination charges (ADR-106) each sale's net sits on the partner's Stripe balance. Nothing released it.
- **Decision:**
  - A daily internal job (`POST /internal/payouts/run`, systemd timer `partner-payouts`, 10:15) pays each partner, in **one Stripe payout per partner**, the net (amount paid − application fee) of its sales that are `paid`, not yet paid out, and whose occurrence ended (`end_at`, else `start_at`) at least `PAYOUT_DELAY_DAYS` ago. Refunded sales are never paid out.
  - New table `partner_payouts` (status `pending → paid | failed | canceled` from the Connect `payout.*` webhooks); `event_orders.payout_id` links each sale to its payout so it is never paid twice.
  - Skipped and retried next run: payouts not enabled on the account, or the **available** balance doesn't cover the amount yet (card funds become available after a few days). Stripe call idempotency key = hash of the exact set of orders + the partner's count of failed payouts: a crashed run can't pay twice, and a retry after a failure is a new payout.
  - A failed/canceled payout returns the money to the partner's balance: its sales are unlinked and paid by the next run.
  - **Refunds are netted out (amended 2026-12-23, found on staging).** A refund reverses the transfer, so Stripe takes it from the partner's balance; the payout amount deducts what it took beyond what was still there for the sale: refunded before payout → New Here's fee if the partner caused it (ADR-107), else nothing; refunded after payout → the sale's net, plus the fee if the partner caused it. Each refund is netted once (`event_orders.refund_payout_id`, unlinked again if that payout fails); deductions larger than what is due carry over (`nothing_to_pay`). Without this, the payout asked for more than the balance and was skipped forever.
  - The partner sees its payouts (amount, date, tickets, status) on its Payments page; its terms there now show the flat payment fee and the payout delay from configuration.
- **Consequences:** A refund after the payout (dispute, late cancellation) takes the partner's balance negative; NewHere is liable to Stripe for it as the Express platform, and Stripe recovers it from the partner's next sales or bank account. No admin payout screen yet (the job's recap and the Stripe dashboard serve). Monthly commission invoices remain to do.

## ADR-109: Monthly commission invoices issued by Stripe, VAT added on NewHere's fee

- **Date:** 2026-12-16 · **Status:** Accepted (client decisions: VAT 20 % added on top; invoices by Stripe; the mandatory billing data). Mock-tested; tax rate, customer, invoice and credit note checked on the sandbox.
- **Context:** ADR-104 requires a monthly commission invoice per partner (one continuous NewHere sequence, credit notes for returned commission). NewHere is VAT-registered; the fee kept on each sale (ADR-106) had no VAT.
- **Decision:**
  - **VAT on top:** NewHere's fee on a sale = commission HT + flat payment fee HT + **20 % VAT** (`COMMISSION_VAT_PCT`) — the Stripe application fee is that TTC total (on a 17.60 € ticket: 1.76 + 0.60 HT + 0.47 VAT = 2.83 €). Orders store `commission_cents` and `payment_fee_cents` (HT) — the invoice lines.
  - **Issued by Stripe Invoicing** on NewHere's account: each partner is a Stripe Customer (`partners.stripe_customer_id`) with its legal name, billing address, SIREN (invoice custom field) and intra-EU VAT number (`eu_vat` tax id). On the 1st (`POST /internal/commission-invoices/run`, timer `commission-invoices`), one invoice per partner for last month's sales: two HT lines (commission, payment fees) with an exclusive 20 % Tax Rate (found or created once, tagged `newhere=commission_vat_20`), finalized and **paid out of band** — the fees were already kept on each sale. Stripe numbers it and hosts the PDF.
  - Invoiced sales: partner sales paid that month (`paid_at`), still paid, or refunded with NewHere's fee kept (ADR-107). A sale refunded after invoicing with the fee given back gets a **credit note** on its invoice at the next run (paid out of band too).
  - **Billing identity required** before any invoice: legal name, billing address (line, postal code, city, country), SIREN (9 digits), VAT number when `vat_regime = assujetti`. Collected on the partner profile (« Facturation » section); a partner missing any is skipped by the run and sees a notice on its Payments page. The partner lists its invoices and credit notes with the Stripe PDF.
  - Idempotent: invoiced orders are linked to their invoice; Stripe calls carry idempotency keys derived from the exact set of orders.
- **Consequences:** **Stripe dashboard setting required:** invoice numbering "sequential across the account" (Settings → Invoices → Invoice numbering) so NewHere has one continuous sequence — by default Stripe numbers per customer. Stripe Invoicing is billed per invoice (Starter plan ~0.4 % of the invoice amount, or Plus). VAT is rounded per sale when collected and on the totals in the invoice: they can differ by a cent. French B2B e-invoicing (issuance through an approved platform, Sept. 2027 for NewHere's size) is not covered by Stripe PDFs; to revisit before then. Supersedes the "no VAT" fee of ADR-106.

## ADR-110: The partner pays the actual Stripe fee — cap held, then trued up

- **Date:** 2026-12-16 · **Status:** Accepted (client decision, "option 1"). Mock-tested; fee read and application-fee refund checked on the sandbox.
- **Context:** With destination charges (ADR-106) Stripe debits its processing fee from NewHere, and the application fee is fixed before the payment, when the actual fee (which depends on the buyer's card: 1.5 % + 0.25 € for EEA cards, up to 3.25 % + 0.25 € for non-EEA cards) isn't known. The flat 2 % + 0.25 € estimate of ADR-106 made partners overpay on most sales and NewHere lose on foreign cards. Direct charges, where Stripe bills the fee to the partner natively, are refused for new platforms on Express accounts.
- **Decision:**
  - At payment time NewHere holds a **cap** as the payment fee: `STRIPE_FEE_CAP_PCT` 3.25 % + `STRIPE_FEE_CAP_FIXED_CENTS` 25 (Stripe's dearest card rate in France), + VAT (ADR-109), in the application fee.
  - As soon as Stripe reports the actual fee (`latest_charge.balance_transaction.fee_details[stripe_fee]`), NewHere **gives the partner back the difference** — a partial refund of the application fee (`ApplicationFee.create_refund`, idempotency key per sale) — and the order is trued up: `stripe_fee_cents`, `payment_fee_cents` = the actual fee, `application_fee_cents` = commission + actual fee + VAT, `payment_fee_settled_at`. Done in the `checkout.session.completed` handler, and as a catch-up sweep at the start of the payout run (so the partner is paid the trued-up net) and the invoice run (so the invoice carries the actual fees: line « Frais de paiement Stripe refacturés »).
  - A fee above the cap (not expected for cards) is absorbed by NewHere and logged. A sale refunded with NewHere's fee given back needs no true-up.
- **Consequences:** Partners pay exactly the Stripe fee of each sale, with NewHere's 20 % VAT on it (re-invoicing NewHere's cost is part of its service). Supersedes the flat payment fee of ADR-106. The regulatory qualification of the whole destination-charge + 7-day hold set-up (payment services) is unchanged by this and is to be validated with counsel before going live.

## ADR-111: Admin « Partenaires » lot 1 — partner code, suspend / archive instead of Remove, history, admin two-factor

- **Date:** 2026-12-24 · **Status:** Accepted (SPEC-admin-partenaires v3, lot 1; choices validated by the client on 2026-12-24). Supersedes the partner removal of ADR-101.
- **Context:** « Remove » (ADR-101) cancelled and refunded every future date of the partner's events, deleted its invitations and memberships, and could not be undone or audited. Partners had only `active`/`deleted`. The `?ref=` code was a random hex string nobody saw. The two founders shared one admin account without a second factor.
- **Decision:**
  - **Partner code**: `partners.ref_code`, kept as the only code (no second system), now readable: 4 to 8 letters from the name + 2 digits from 2-9, upper case, e.g. `MARINA27`; padding letters exclude O and I. Generated at insert, never changed, unique in base. The migration replaced every hex code (old links stop resolving, accepted). Matched without case or spaces. The admin copies `/join?ref=CODE`; `/join` stores the code and opens signup. Attribution itself (30 days, manual entry, locking) is lot 3.
  - **Statuses**: stored `active | suspended | archived`; for an active partner the list shows `to_invite` (no pending invitation, no member), `invited` (a pending invitation) or `active` (a member joined), derived in SQL. `deleted` became `archived`.
  - **Suspend**: offers and events hidden from every public and member listing and from purchase / registration / waitlist (`services/partner_visibility.py`); code ignored; **nothing cancelled or refunded**, sold tickets stay valid and check-in works. The team keeps a read-only portal: creating or editing content returns `409 partner_suspended`. Reactivate restores.
  - **Archive**: the partner leaves. Same hiding, the team loses portal access, pending invitations are cancelled. **Future dates are not cancelled.** Not reactivable. Members and records are kept.
  - **Hard delete**: only for a partner with no member, offer, event, promo, sale, referred sale / participant / waitlist / user, payout, invoice or Stripe account; else `409 partner_has_history`, checked server side.
  - **Invitations**: « Inviter un partenaire » (`POST /admin/partners/onboard`: name, type, optional email; the code is previewed; without email the admin copies the link). Reminder (single, or all pending invitations unanswered for 7 days), cancel; invitations are kept with `reminded_at` / `cancelled_at`.
  - **Type and badge**: `partenaire | city_connector`, « Vérifié » badge with date and author. Same screens and rights.
  - **List**: `GET /admin/partners` searched (name, member or invitation email, code), filtered (status, type, creation period), sorted, 50 per page. Rank and referred users are hidden until lot 3.
  - **History**: every partner action (created, invited, reminded, invitation cancelled, suspended, reactivated, archived, deleted, type, badge, profile edited by an admin) goes to `admin_audit_logs` with `partner_id` and `before` / `after`. Suspending or archiving emails the other admins (no blocking double validation).
  - **Admin two-factor**: GoTrue TOTP. When `ADMIN_MFA_REQUIRED` is on (default in staging/prod), an `admin` / `super_admin` whose token is not `aal2` gets their admin roles withheld by `get_current_user` and `/me` returns `mfa_required`; the admin surface shows enrollment (QR code) or the code prompt. One named account per founder; the shared account is disabled.
- **Consequences:** No admin action cancels a partner's tickets any more; refunds stay per event (ADR-073). Old `?ref=` hex links are dead. The partner list query uses correlated subqueries (fine at hundreds of partners). Lot 2 (review queue, direct publishing, locked fields) and lot 3 (attribution) build on this.

## ADR-112: Home page without the Beta, email + password first, 12-character password

- **Date:** 2026-12-30 · **Status:** Accepted (client decision). Supersedes the Beta landing of ADR-090 and, for the home page, « password is gone from every sign-up screen » of ADR-092.
- **Context:** The home page still recruited beta testers. The client wants a page that says what New Here offers and lets people sign up or sign in on the spot, email + password first, Google and the email link second.
- **Decision:**
  - **Home page:** logo, photo banner, short pitch and three benefits (S'installer, Rencontrer, Découvrir), and one card (`components/home/auth-card.tsx`) with a sign-up tab (default) and a sign-in tab. No mention of the Beta. Copy in `i18n/messages/home.ts` (fr/en/es).
  - **A password never skips the address check.** GoTrue runs with `MAILER_AUTOCONFIRM=true`, so a plain `signUp` would open an account, and attach its guest purchases (ADR-092), on someone else's address. The card sends the 6-digit code first, then saves the password with `updateUser` once the session exists. The password stays in memory, never in storage. If the link is opened in another tab, the first tab picks the session up and saves it; if it is opened on another device, the account exists without a password (email link or « Mot de passe oublié ? »).
  - **Password rule:** 12 characters with upper case, lower case, digit and special character (CNIL recommendation for a password used alone). Enforced by GoTrue (`GOTRUE_PASSWORD_MIN_LENGTH`, `GOTRUE_PASSWORD_REQUIRED_CHARACTERS`), explained by `lib/password.ts` on the home page, the reset screen and partner invitations. Existing passwords keep working until changed.
  - **Consent unchanged:** both boxes of ADR-092 are required, for the three methods; the buttons stay active and say what is missing.
  - **Footer:** links to the six legal pages of newhere.fr. `--coral` (New Here pink) joins the tokens, for decoration only.
  - **Beta questionnaire removed from sign-up** (client decision, 2026-12-30). `/register` and `/join?ref=` now lead to the home page with their parameters; the three-step screen and the form are deleted. New accounts go straight to the A1 onboarding (ADR-091), which asks what the app uses. The language is the one shown on the home page.
  - **First name:** without `/register`, nothing asked for it and the account showed the start of the email address. The onboarding welcome now asks for it in that case.
  - **Age:** the « J'ai 18 ans ou plus » box is enough; no date of birth is collected. The CGU and privacy policy are corrected to say so.
- **Consequences:** Answers already collected stay in `beta_survey_responses`, readable at `GET /admin/beta-surveys`, exported and erased with the account. Dropping the table and its endpoints is a later step, once the client no longer needs the answers. No API change, so no new API story: the consent gate is covered by `test_signup_consent_journey.py`, the page by `routes/home.test.tsx`. **Open risk, older than this ADR:** with autoconfirm on, GoTrue's public `/signup` endpoint itself still opens a session on an unverified address, and partner invitations rely on it. Closing it means turning autoconfirm off and moving invitations to the code.
