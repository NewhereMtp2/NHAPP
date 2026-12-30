# 06 - API Contracts

## API principles

- FastAPI is the public business API.
- Frontend never writes directly to business tables.
- All endpoints return JSON.
- API version is selected by request header (`X-API-Version`, or an `Accept` media type); URLs are unversioned. MVP serves v1; absent header = current stable (ADR-034).
- Errors use RFC 9457 Problem Details (`application/problem+json`) with a stable `code`; no internals leaked (ADR-035).
- All authenticated endpoints require bearer token.
- RBAC is enforced server-side, deny-by-default; tenant scoping via mandatory `filter_by_city` helpers (ADR-014).
- Every city-scoped read/write filters by `city_id`; tenant isolation is enforced in FastAPI, never returning another city's data (ADR-013). City-scoped admins are restricted to their granted city.
- App endpoints require an active user subscription (ADR-016). Without one, they return 402/403. Exceptions: auth, billing/checkout, account, health, and the `/public/*` surface.
- `/public/*` endpoints are unauthenticated, exposed for the corporate-site iframe, and never leak app or user data (ADR-017).

## Auth

### GET /me

Returns current authenticated user.

Response:

```json
{
  "id": "uuid",
  "email": "user@example.com",
  "display_name": "Vincent",
  "roles": ["user"]
}
```

## User profile

### GET /profile

Returns current user's profile, including the contact channels `phone`/`whatsapp`/`telegram`/`instagram` and `social_visibility` (`matches_only` | `never`).

### PATCH /profile

Updates current user's profile.

Body:

```json
{
  "display_name": "Vincent",
  "city": "Montpellier",
  "interests": ["live music", "indie games", "natural wine"],
  "preferred_category_slugs": ["concert", "networking"],
  "allow_contact_requests": true,
  "social_visibility": "matches_only",
  "phone": "+33611111111",
  "whatsapp": "+33611111111",
  "telegram": "@vincent",
  "instagram": "@vincent"
}
```

`preferred_category_slugs` must be slugs from the controlled taxonomy (`GET /categories`); `interests` is free text and only feeds the embedding (ADR-019). The contact channels are revealed to a match (ADR-024), gated by `social_visibility` (a blank channel isn't shared); an empty string clears a channel.

### Arrival referential & onboarding (ADR-091)

- `GET /profile/onboarding` → `{questions[{key, required, answered, skipped}], next_key, answered_count, total, remaining, completed, completed_at, arrival_status}`. `next_key` = first unanswered question (resume).
- `PUT /profile/onboarding/{key}` — `key` ∈ `arrival_month | situation | districts | languages | priority_needs`. Body `{value, skipped=false, source="onboarding_a1"}`; `value` is `"YYYY-MM"` for `arrival_month` (24 months back → 12 ahead), a list of strings otherwise. Only `districts` can be skipped (`onboarding_question_required`). `languages` writes `spoken_languages`. `source` ∈ `onboarding_a1|activation_b1|matching_b3|profile`. Returns the new state. Errors: `invalid_onboarding_question`, `invalid_onboarding_answer`, `invalid_onboarding_source`.
- `GET /profile/districts` → `[{sector, districts[]}]`, the Q3 vocabulary.
- `GET /profile` additionally returns `arrival_month`, `arrival_status` (`not_arrived|recent|settled`, computed), `situations`, `districts`, `priority_needs`.

### Sign-up consent & guest purchases (ADR-092)

- `POST /auth/sync` accepts an optional body `{adult_confirmed, terms_accepted, locale}`. When the call would **create** the account, both booleans must be true, else `403 adult_confirmation_required` and nothing is created; an existing account ignores the body. Creation stamps `adult_confirmed_at`/`terms_accepted_at`, takes the name from GoTrue `user_metadata` (`display_name`/`full_name`/`name`), and attaches every guest admission/order bought with that email.
- `POST /account/purchase-link/request` `{email}` → 204; mails a 6-digit code to that address (same answer whether purchases exist or not). `429 code_resend_too_soon` within 30 s.
- `POST /account/purchase-link/confirm` `{email, code}` → `{linked}`; attaches that email's guest admissions/orders. Errors: `code_invalid` (422), `code_expired` (410, also after use), `code_too_many_attempts` (429, after 5 wrong codes).

### Porte B — guest purchase (ADR-093)

- `POST /public/occurrences/{id}/register|checkout` bodies add `adult_confirmed`, `terms_accepted` (both required → else `403 adult_confirmation_required`), `locale`, `ref` (partner code; unknown = ignored). Checkout returns to `/public/events/{slug}?checkout=success&order={id}` or `?checkout=cancelled`. A purchase whose email belongs to an account is attached to it.
- `GET /public/events/{slug}` adds `partner_name`, `partner_logo_url`, and per occurrence `participant_count`.
- `POST /public/occurrences/{id}/waitlist` `{email, locale, ref}` → 204, idempotent.
- `GET /public/orders/{order_id}` → `{status, event_title, start_at, holder_name, email, amount_cents, currency, has_account}` (B-3 confirmation; the order UUID is the bearer).
- `POST /auth/sync` also accepts `activation_step` (B-3|M4|M5|B-5|B-6); account creation accepts the 18+ + CGV of a guest purchase with the same email.

### B3 matching form (ADR-095)

- `POST /occurrences/{id}/matchable` `{opt_in, interests?, languages?, context?: friend|pro|both, consent?}` — the first turn-on needs `consent: true` (else 422 `matching_consent_required`); languages answer Q4 with source `matching_b3`.
- `GET /profile/matching` → `{interests, languages, context, consented}` — prefills the B-5 form.

### Accounts-only matching, M6 unsubscribe (ADR-096)

- `POST /public/occurrences/{id}/register` and `/checkout`: `match_opt_in: true` requires `matching_consent: true` (422 `matching_consent_required`).
- `POST /public/journey-unsubscribe` `{email, t}` → 204; bad signature → 400 `invalid_unsubscribe_link`. Stops M6 for that email.

### Arrival-journey reminders (ADR-094)

- `POST /internal/journey-reminders/run` (internal key) → `{code: sent}`; M2/M3/M5/M6 + waitlist alert, one per recipient per 24 h. Hourly 09–20 h.

## Account and privacy

### GET /account/subscription

Current subscription status for the account view (ADR-059). Returns `{ status ('none' | 'incomplete' | 'active' | 'canceled'), is_active, plan, current_period_end, cancel_at_period_end, canceled_at }`. Gate-exempt (account management).

### POST /account/cancel-subscription

Cancels the user's subscription **at period end** (ADR-059): access continues until `current_period_end`, then no renewal — no refund/proration. Idempotent (re-cancelling is a no-op). `no_active_subscription` (409) if there is nothing to cancel. No request body; returns the same shape as `GET /account/subscription`. Gate-exempt.

### GET /account/export

Right of access/portability. Returns the current user's personal data as JSON (account, profile, category preferences, registrations, participations, subscriptions, orders, offer redemptions, notifications). Excludes other users' data. (ADR-053)

### POST /account/delete

Right to erasure. Immediately anonymizes the account (ADR-015/053): the `users` row is kept as a **scrubbed tombstone** (`status='anonymized'`, PII cleared) so it stays the anonymized link target for retained accounting records. Deletes personal non-accounting data (notifications + deliveries, notification preferences, category preferences, the user's blocks); anonymizes attendance rows (registrations/participants/tickets PII); retains `subscriptions`, order/ticket amounts, `promo_code_redemptions`, `user_reports`. Idempotent — a second call returns `account_already_anonymized` (409). No request body. Returns `{ "status": "anonymized" }`.

> No persistent per-user Qdrant vector exists at MVP (recommendation embeds user signals ad-hoc), and there is no `account_deletion_requests` table — the tombstone + `deleted_at` are the record.

## Categories

### GET /categories

Returns the active controlled taxonomy (id, slug, label, sort_order) for onboarding pickers and discovery filters. See ADR-019.

## Events

Event and offer read models (summary + detail) carry a computed **`publisher`** block
`{ name, logo_url, website_url, is_first_party }` — the owning partner, or the NewHere brand when
first-party (`partner_id NULL`, ADR-048). The UI renders both identically (name + logo).

### GET /events

Query params:

- status          # staff only; asking for it switches to the editorial view (ADR-078)
- category        # category slug; events having that category (primary or not) match
- city
- start_after
- include_past    # default false: an event with no scheduled occurrence left is out of the catalog (ADR-078)
- limit
- offset          # offset paging (ADR-074); the member finder loads more by advancing it

Ordered soonest-first on the next scheduled occurrence; featured hoists (ADR-048/078). The member rules apply to every caller, staff included.

### GET /events/{slug}

Returns published event detail, its images, its categories (primary flagged) and its upcoming occurrences. `{slug}` also accepts the event's `previous_slug`, so links shared before a re-slug keep resolving (ADR-078). Capacity-aware fields (`capacity`, `seats_remaining`, `is_sold_out`) are per occurrence (ADR-031). Registration, checkout, check-in, participants, matching and rating all target an occurrence id below.

### POST /events

Admin or partner endpoint. Creates the event definition and its occurrences (ADR-031). Dates are given **either** as a single `start_at` (+ optional `recurrence_type` weekly/monthly preset over the horizon) **or** as an explicit `occurrences: [{start_at, end_at?}]` list of arbitrary dates (custom mode → stored non-recurring); exactly one is required. `city_id` is **optional**: a partner event derives its city from the partner; an admin event defaults to the active city (ADR-057).

### PATCH /events/{id}

Admin or owning partner endpoint.

### POST /occurrences/{id}/register

Registers current user to one occurrence (date). Returns 409 `event_sold_out` when the occurrence is at capacity.

### POST /occurrences/{id}/cancel-registration

Cancels current user's registration for that occurrence.

### POST /occurrences/{id}/check-in

Self check-in for the authenticated attendee by scanning the occurrence QR. Body `{ "checkin_code": "..." }`; on success the registration becomes `attended` (ADR-023). Returns 409 if not registered or code invalid.

### POST /admin/occurrences/{id}/attendance

Event admin marks attendance manually for an occurrence (the only path for anonymous paid holders). Body references a `participant_id` (the single admission table, free or paid) and sets `attended`/`no_show` (ADR-023/024).

### POST /occurrences/{id}/cancel

Admin-only (admin/super_admin, city-scoped). Cancels one occurrence (ADR-031): marks it `cancelled`, cancels active registrations and marks paid tickets `refunded` (frees capacity), **logs the refund list to `admin_audit_logs`** (`action='cancel_occurrence'`), and notifies attendees (accounts via the notification layer; anonymous via FR email). No real Stripe refund at MVP — the list is recorded for the operator. Re-cancelling returns 409 `occurrence_cancelled`. Optional body `{ "partner_caused": bool }` (default false): true when the partner asked for the cancellation — on partner sales NewHere then keeps its fee on the refunds (ADR-107). Returns `{ status, refunds: [{ ticket_id, order_id, user_id, email, amount_cents }], notified }`.

## Recommendations

### POST /internal/recommendations/send

Internal (`X-Internal-Key`) **weekly recommendation digest** (ADR-051): for each eligible user
(active, has a city, email opt-in) not digested within `recommendation_min_interval_days`, computes
their top recommended event (same engine) and emails it via `notify_recommendation` (localized).
Pinged weekly by a deploy-time cron/systemd timer. Returns `{ users, sent }`.

### GET /recommendations/offers

Services & produits matched to the current user, for Discover (ADR-090). `?limit` (1-30, default 6).
Response: `{ "items": [{ "offer_id", "score", "reason", "summary": OfferSummary }] }`. Same signals
as events; cold start = featured first, then newest. Offer summaries carry `requires_premium`.

### PUT /account/beta-survey · GET /account/beta-survey

Beta intake questionnaire (ADR-090), no longer called by the app since ADR-112; kept for past answers. Body `{ "answers": {…} }` (free-form, ≤20 KB). Upserts one row
per user; seeds `arrival_situation` on the profile. GET returns `{ answers, updated_at }` or null.
Gate-exempt. Admin read: `GET /admin/beta-surveys` → `[{ user_id, display_name, email, locale,
answers, created_at }]`.

> ADR-090 also adds `tier` (`free|premium`) to `GET /account/subscription`, `member_price_cents` to
> event summary/detail, `arrival_situation` + `shared_contact_channels` to `GET/PATCH /profile`, and
> `402 premium_required` on `POST /offers/{id}/redeem` for a discount-only offer without Premium.

### GET /recommendations/events

Returns recommended events for current user.

Response:

```json
{
  "items": [
    {
      "event_id": "uuid",
      "score": 0.92,
      "reason": "Matches your interest in live music and local meetups.",
      "summary": { "id": "uuid", "slug": "...", "title": "...": "…full EventSummary" }
    }
  ]
}
```

Each item carries the full `EventSummary` (ADR-074) so Discover renders the card directly, without cross-referencing the paginated `GET /events` list.

## Scraped events

### POST /internal/scraped-events

Ingestion entry point: an adapter submits candidate events in the normalized contract (ADR-036), tagged with their `source_id`. The payload is validated against the contract; malformed candidates are rejected. Source-agnostic — same endpoint for any adapter type.

Auth:

- internal API key or signed request

### POST /internal/scraped-events/raw

Ingestion entry point for **unstructured** source items (ADR-054): an adapter submits raw text
(`source_url`, `raw_title`, `raw_content`, `city_slug`, optional category/start/venue), and the LLM
`structure()` seam derives the normalized `title`/`description` before running the same pipeline
(dedup + review queue). For sources that can't pre-normalize (scraped HTML). Internal API key. Returns
the created `ScrapedEventResponse` rows.

### /admin/sources

Back-office CRUD for the `sources` registry (ADR-036): create/list/update sources (name, type, adapter_key, config, schedule, `is_active`, `city_id`); enable/disable without redeploy.

### GET /admin/scraped-events

Admin review queue.

### POST /admin/scraped-events/{id}/approve

Creates or updates an event from scraped event.

### POST /admin/scraped-events/{id}/reject

Rejects scraped event.

## Partners

### GET /partners/{id}

Returns partner profile.

### POST /admin/partners

Creates partner organization.

### POST /admin/partners/{id}/invite

Creates invitation link for partner onboarding.

## Offers

### GET /offers

List published offers, city-scoped (members). Staff/partner may pass `?status=` to see drafts.

### GET /offers/{id}

Offer detail. Members see published only; staff/partner see their own at any status. Includes
`redemption_count` and `redeemed_by_me`.

### POST /offers

Create an offer (admin/partner roles). Body: `partner_id`, `city_id`, `title`, `description`,
`offer_type`, `source_locale`, `starts_at`, `ends_at`, `status` (`draft`|`published`). With a
`partner_id`, city is taken from the partner and ownership is enforced (ADR-046). **Omitting
`partner_id` creates a NewHere first-party offer** (`partner_id NULL`) — platform admins only, and
`city_id` is then required (ADR-048). A partner user who omits `partner_id` → `partner_required`.

Also accepts `price_cents` (facial price for a non-member), `discount_pct` (member discount applied
to it) and `gift_text` (ADR-075). `offer_type: "affiliate_link"` and `affiliate_url` are **staff
only**: a partner gets `403`, and an `affiliate_url` on any other type is `422 invalid_offer_type`.

### PATCH /offers/{id}

Update/publish/archive an offer (admin/partner roles, ownership-checked). Same benefit fields as
POST, plus `clear_price_cents` to drop the facial price (mirrors `clear_ends_at`).

### GET /partner/offers

Offers across every partner the caller manages (partner self-service surface).

### POST /admin/orders/{order_id}/refund

Refund one ticket order through the payment provider and free its seat (ADR-088). Admin-only —
the balance is NewHere's, not the partner's. Optional body `{ "reason": "…", "partner_caused": bool }`,
recorded on the audit entry; `partner_caused` (default false) = the partner asked for it, so on a
partner sale NewHere keeps its commission and payment fee (ADR-107). Idempotent: an already-refunded order returns unchanged. `refund_failed` (502) when
the provider refuses, and the order stays `paid`.

### GET /admin/payments/breakdown

Ticket revenue grouped by `category` | `partner` | `month` (`by`, default `category`), over an
optional `since`/`until` window (ADR-087). Rows: `key`, `label`, `orders_paid`, `gross_cents`,
`refunded_cents`, `net_cents`. Grouped on the **primary** category only; a partnerless event lands
on the `newhere` key. Admin-only, city-scoped.

### POST /events/{id}/duplicate · POST /offers/{id}/duplicate

Copy a content item into a new **draft** (ADR-086). Optional body `{ "title": "… (copie)" }` — the
caller supplies the localized suffix. Never copies `status`, `published_at`, `moderation_note`,
`is_featured`, `previous_slug`, `source_url`, or check-in codes. Returns the copy's detail (201).

### POST /offers/{id}/redeem

Marks offer as used by current user; idempotent (`UNIQUE(offer_id, user_id)`, ADR-046). Optional
`rating` (1-5) / `comment` (ADR-027) and optional `promo_code` — a partner coupon scoped to this
offer, validated and consumed here; an invalid/exhausted code fails the whole redeem (ADR-085).

### POST /admin/offers/{offer_id}/broadcast

NewHere admin pushes an offer to an audience (ADR-026), admin-only. Body: `channel`
(`email`|`whatsapp`), `email_body` (free text, email) or `template_id` (whatsapp), and `audience`
`{ scope: all|manual|filtered, user_ids?, city_id?, categories?, locale? }`. Fans out one localized
`notifications` row per recipient (free text translated per recipient on email; the offer title
fills the approved template variable on WhatsApp), dispatched via the notification layer respecting
opt-ins; audited in `offer_broadcasts`. Returns `recipient_count` and `status`.

## Social

### GET /occurrences/{id}/participants

Post-event match list for one occurrence: checked-in participants (accounts + anonymous, ADR-023/024) the caller may see, excluding non-matchable and blocked. The caller must be an **attended, matchable** participant, else `not_a_participant`. Returns `participant_id` and `display_name` per entry.

### POST /occurrences/{id}/matchable

A registered attendee (free or paid) opts in/out of **this event's** match list. Body `{ "opt_in": bool }` → sets `event_participants.is_matchable`; settable any time before/after check-in (ADR-024). Returns `{ occurrence_id, is_matchable }`; `not_a_participant` if not registered. (Free register also accepts `match_opt_in`; paid checkout accepts `match_opt_in` on `POST /occurrences/{id}/checkout`.)

### POST /occurrences/{id}/match-intents

Records the caller's intent toward another participant at that occurrence. Body `{ "to_participant_id": "uuid", "relationship_type": "friend|pro|romantic" }`. If the reverse intent already exists, a `matches` row is created and both are notified (ADR-024). Returns `{ matched, match_id }`. Typed errors `invalid_relationship_type`, `invalid_match_target`.

### POST /occurrences/{id}/match-invites

Organizer/admin sends the post-event « you can match » **prompt** to **every matchable participant**
not yet prompted — accounts via an in-app/email `match_prompt` notification, anonymous via a scoped
magic-link email (ADR-050). Idempotent (`event_participants.prompted_at`). Returns `{ sent }`.

### POST /internal/match-prompts/run

Internal (`X-Internal-Key`) **auto sweep** (ADR-050): prompts every occurrence ended ≥
`match_prompt_delay_hours` ago (recent window) with un-prompted matchable participants — same logic
as the organizer endpoint. Pinged daily by a deploy-time cron/systemd timer. Returns `{ occurrences, sent }`.

### POST /occurrences/{id}/rate

A checked-in participant rates the occurrence 1-5 (`rating`, optional `comment`), stored on their `event_participants` row (ADR-027). Matching opt-in is not required; a non-attendee → `not_a_participant`.

### POST /occurrences/{id}/match-invites

Organizer/admin emails a scoped match-only magic link to each anonymous, matchable attendee of the occurrence (issues a `match_access_tokens` row, 30-day expiry; idempotent). Returns `{ sent }` (ADR-024/049).

### GET /match/access?token=… · POST /match/access/match-intents?token=…

Token-scoped anonymous matching surface (ADR-049). **No account / no subscription gate** — the magic-link token is the only credential. `GET` returns the holder's `participant_id`/`display_name` + the occurrence's other matchable `participants`; `POST` records a typed intent (same reciprocity/match as the account surface). Invalid/expired token → `invalid_match_token` (401).

### POST /occurrences/{id}/participants/{pid}/block · …/report

Account-to-account moderation (ADR-024). `block` hides both directions from the match list and blocks intents; `report` (`{ reason, details? }`) feeds the admin queue. The participant's `user_id` is resolved server-side (never exposed); an anonymous target → `cannot_moderate_anonymous`. Both `204`.

### POST /matches/block · POST /matches/report

The same two actions, reachable from the connections list instead of an occurrence's participant list (ADR-079) — the screen you use when you want out is "Rencontres", not the event where you met. Body `{ user_id }`, plus `{ reason, details? }` for report. Both `204`. A blocked person also disappears from the blocker's own `GET /matches`.

### GET /admin/users/{id} · DELETE /admin/users/{id}

The member sheet (ADR-080): identity, contact channels, locale, status, roles, city, interests/languages/preferred categories, full subscription history, registrations with attendance, reciprocal matches (**displayed type + both real types**), and report counters. Read-only. `DELETE` runs the same immediate anonymization as a self-service RGPD erasure (ADR-015), audited; there is no hard delete and an admin cannot delete their own account here. `GET /admin/users?q=` matches display name **or** email; suspended accounts stay listed.

### POST /account/resume-subscription

Undo a scheduled cancellation while the paid period is still running (ADR-081). Idempotent, `no_active_subscription` (409) if nothing is running. `POST /billing/create-subscription-checkout` is refused with `subscription_already_active` (409) whenever a subscription is live — resubscribing during a cancelled-at-period-end window used to open a second Stripe subscription and bill twice.

### POST /internal/subscriptions/lapse

Closes out subscriptions whose paid period has ended (ADR-081). Idempotent, returns `{lapsed}`. Daily timer.

### GET /admin/reports?status=open|reviewed

Admin moderation queue, newest-first (ADR-024/079). Each row carries both parties by **id and display name**, the reported account's `status`, `reports_against_user` (one report is noise, three is a pattern), and — once closed — `resolution`/`resolution_note`/`resolved_at`. Omitting `status` returns both.

### POST /admin/reports/{id}/resolve

Closes a report with an explicit outcome (ADR-079). Body `{ action: "dismiss" | "warn" | "suspend", note? }`. `warn` and `suspend` email the moderated member in their locale; `suspend` also sets `users.status='suspended'`. Returns the updated `AdminReport`. Typed errors: `invalid_moderation_action` (422), `report_already_resolved` (409), `report_not_found` (404).

### POST /admin/users/{id}/suspension

Suspend or reinstate an account outside any report, from the member sheet. Body `{ suspended: bool }`, `204`. An anonymized account (ADR-015) and the caller's own account are refused (`forbidden`). A suspended account is then refused everywhere with `account_suspended` (**401**, so the client drops the session and the login screen can explain).

### GET /matches

The caller's matches across every occurrence (newest first): the other person's `display_name`, the `event_title`/`start_at`, `my_type`/`their_type` (each side's expressed relationship type), and a **`contact`** block — the matched person's revealed channels (`phone`/`whatsapp`/`telegram`/`instagram` for an account, gated by `social_visibility`; `email` for an anonymous attendee; empty channels omitted). A match is what unlocks the contact (ADR-024).

### POST /occurrences/{id}/rating

Optional 1-5 rating of an occurrence by a checked-in participant, stored on `event_participants` (ADR-027). Available to accounts and to anonymous attendees via their match-only access. Body `{ "rating": 1-5, "comment": "optional" }`.

### GET /matches

Returns the caller's matches (other participant, both chosen types, event).

### POST /match/access

Redeems an anonymous match-only magic-link token (`match_access_tokens`). Body `{ "token": "..." }`; returns a scoped session limited to the matching surface (no subscription gate). Used by anonymous attendees.

### POST /users/{id}/block

Blocks a user.

### POST /users/{id}/report

Reports a user.

## Notifications

### GET /notifications

Current user's notifications.

### PATCH /notification-preferences

Body:

```json
{
  "whatsapp_enabled": true,
  "email_enabled": true,
  "push_enabled": false,
  "in_app_enabled": true
}
```

### POST /internal/notifications/send-pending

Internal job endpoint or worker trigger.

## Payments

### POST /admin/promo-codes

NewHere creates/lists promo codes (ADR-025). Partners use `POST /partner/promo-codes` for their own codes. Body sets kind (`account_signup`|`event_payment`|`offer_redemption`), discount (percent/amount), max uses, validity, optional event/offer/city scope; a Stripe coupon is mirrored on creation — except for `offer_redemption`, which is never charged through Stripe (ADR-085).

### POST /billing/create-subscription-checkout

Creates Stripe Checkout session for user subscription. Accepts an optional `promo_code` (kind `account_signup`); a valid code applies its mirrored Stripe coupon and records a redemption.

### POST /occurrences/{id}/checkout

Creates Stripe Checkout session for a ticket to one occurrence. Accepts an optional `promo_code` (kind `event_payment`). Returns 409 `event_sold_out` when the occurrence is at capacity (checked at session creation).

### POST /webhooks/stripe

Receives Stripe events (no auth; verified by `Stripe-Signature` via `STRIPE_WEBHOOK_SECRET`).
Idempotent per `stripe_event_id`; on `checkout.session.completed` activates the subscription or
issues the ticket (reuses `complete_subscription`/`complete_order`); on `customer.subscription.deleted`
ends the subscription (`status='canceled'`) when its paid period closes (ADR-059). Real mode only —
the stub uses `/dev/stripe/complete`. (ADR-058)

### POST /admin/promos · DELETE /admin/promos/{id}

Admin-only (not gated). Create a promo code (mirrors a Stripe coupon — a failed mirror blocks
activation, ADR-025) / disable it (deletes the coupon). Body: `code`, `kind`, `discount_type`
(percent|amount), `discount_value`, optional `currency`/`event_id`/`city_id`/`max_uses`/validity.

## Public embeddable (iframe)

Unauthenticated surface for the corporate-site iframe. Anonymous visitors only; never exposes app/user data. Always uses the facial price (no member discount).

### GET /public/events

Browsable list for the events iframe (ADR-077). Query params: `category`, `is_free`, `q` (title
search), `limit` (default 12, **max 50**), `offset`. Returns `{ items, total, limit, offset }` of
`PublicEventCard`. Scope is the **active city** (`resolve_current_city`, ADR-013/057) — a public
caller has no user to derive the tenant from and cannot pivot to another city. Only `published`
events that still have a scheduled **future** occurrence. Each card carries the facial price *and*
`member_discount_pct` (ADR-075).

### GET /public/offers

Same shape for the Services & Produits iframe. Query params: `offer_type`, `q`, `limit`, `offset`.
Published and within the active window (`starts_at`/`ends_at`, nulls = open-ended). Cards carry
`price_cents`, `discount_pct`, `gift_text` and `affiliate_url`.

### GET /public/categories

The taxonomy (slug + label) for the embed's category filter — `GET /categories` needs a session.

### GET /public/events/{slug}

Public event detail for embedding, with its upcoming occurrences; `seats_remaining` and `is_sold_out` are per occurrence so the iframe can show availability.

### POST /public/occurrences/{id}/register

Registers an anonymous visitor to a free occurrence. Collects name + email + an optional match opt-in (stored as an `event_participants` row, `access='free'`, `user_id = null`; name feeds check-in and, if opted in, the match list). Returns 409 `event_sold_out` when at capacity. Duplicate (same email, same occurrence) is rejected/idempotent.

Body:

```json
{
  "name": "Guest Name",
  "email": "guest@example.com",
  "match_opt_in": true
}
```

### POST /public/occurrences/{id}/checkout

Creates a Stripe Checkout session for an anonymous ticket purchase on one occurrence. Collects name + email + an optional match opt-in (stored on the `event_orders` row: `email`, `holder_name`, `match_opt_in`). Accepts an optional `promo_code` (kind `event_payment`; redemption recorded with `user_id = null`). On payment, a paid `event_participants` row is created (carrying those fields), with `user_id = null` (participant-first, ADR-024). Returns 409 `event_sold_out` when at capacity.

Body:

```json
{
  "name": "Guest Name",
  "email": "guest@example.com",
  "match_opt_in": true
}
```

## WhatsApp

### POST /webhooks/whatsapp

Receives WhatsApp callbacks and user messages if enabled.

## Health

### GET /health

Returns service health.

### GET /admin/health/dependencies

Admin-only dependency health check:

- database
- qdrant
- storage
- stripe
- n8n

## As-built additions (2026-06-10)

The sections above remain the canonical spec; these reflect endpoints added/changed in the current build.

### Auth / dev
- `POST /auth/sync` — after a GoTrue login, provisions the local `public.users` row (+ profile + notification prefs) **auto-assigned to the active city** (ADR-057) and returns `/me` (ADR-039). Idempotent.
- `POST /dev/login` — stub-only: issues a local JWT for a seeded user (offline tests/dev).
- `POST /dev/stripe/complete` — stub-only: simulates the Stripe webhook (activate subscription / issue ticket).

### Partner portal (role-guarded; not subscription-gated)
- `GET /partner/context` — partners the current user manages (via org membership).
- `GET /partner/events` — the user's partners' events (all statuses).
- `GET /partner/invitations/{token}` — public: invitation info (token = the secret) for the accept page (ADR-041).
- `POST /partner/invitations/accept` — consume an invitation → grant partner role (ADR-041).

### Admin back-office (admin-only)
- `GET /admin/cities` — active cities (for forms).
- `GET /admin/partners` — partners with members (email/role/joined) + pending-invite count.
- `POST /admin/partners` — create partner (org + partner).
- `POST /admin/partners/{id}/invite` — create an invitation magic link (optionally emailed via MJML/Mailpit, ADR-040/041).
- `GET /admin/partners/{id}/invitations` — list a partner's invitations.

### Admin back-office — read-only pilotage (admin/super_admin; city-scoped; ADR-055)
- `GET /admin/dashboard` — KPI bundle (members/subs, ticket revenue, events/attendance, offers, matching, ingestion/moderation/notifications).
- `GET /admin/users?q=&limit=` — members (email/city/plan+status/registrations/roles), email search.
- `GET /admin/audit-logs?action=&limit=` — admin action log (reads `admin_audit_logs`).
- `GET /admin/activity?types=&limit=` — coarse business-activity feed (ADR-068): typed
  `ActivityItem`s merged on read from existing tables (subscriptions, registrations, paid orders,
  approved events, offers, partners, match intents/matches, redemptions, RGPD deletions, reports,
  scrape runs via `job_logs`, admin actions). `types` = CSV filter; city-scoped (scrape/admin = global).
- `GET /admin/payments/summary` — ticket gross/refunded/net (+30j) + subscription counts by plan×status.
- `GET /admin/payments/events?limit=` — revenue per occurrence (orders/tickets paid, refunded, gross/net).
- `GET /admin/payments/subscriptions?plan=&status=&limit=` — subscriptions per user (+ promo if any).
- `GET /admin/matching/occurrences?limit=` — per-event funnel (participants→matchable→intents→matches).
- `GET /admin/matching/matches?type=&limit=` — member↔member typed matches (account/anonymous).

### Check-in (owner or admin; ADR-023)
- `GET /occurrences/{id}/manage` — QR (SVG data-URL) + check-in URL/code + attendees (status + `checkin_method` qr|manual) + per-date occurrence picker for recurring events.
- `POST /occurrences/{id}/attendance` — manual attendance (attended/no_show), ownership-enforced (replaces `POST /admin/occurrences/{id}/attendance`).
- `GET /me/registrations` — the current user's active admissions, free and paid, each with an `access` field (participant-first, ADR-024).

### Storage / workers
- `POST /uploads/presign` — presigned PUT URL for direct-to-storage upload (MinIO/S3, ADR-039).
- `POST /images` — attach an uploaded image to an event/offer (`{ entity_type, entity_id, url, is_cover?, sort_order? }`); admin/partner, ownership = the owning event/offer. `DELETE /images/{id}` removes it. Listings expose `cover_url`; details expose the full `images`.
- `POST /internal/embeddings/run`, `POST /internal/notifications/send-pending` — internal-key worker triggers.

### Cross-cutting
- CORS is configured for the SPA origin(s) (`CORS_ORIGINS`). Per-domain provider modes (`AUTH_MODE`, `STORAGE_MODE`) let real GoTrue/MinIO run while payments/embeddings stay stub. Notification transport via `NOTIFICATION_TRANSPORT` (stub | dev_email | real, ADR-040).

### Error codes (ADR-045)
Errors are RFC 9457 Problem Details (`application/problem+json`) with a stable `code`. The full,
authoritative list lives in `backend/app/core/errors.py` (`ERROR_CATALOG`); the frontend maps codes
to messages in `frontend/src/lib/errors.ts`. Codes are specific per situation (e.g. a register on a
draft event → 404 `event_not_published`, a missing occurrence → 404 `occurrence_not_found`), never a
generic `not_found` for distinct resources.

## Partner payments (Stripe Connect, ADR-105 → ADR-108)

### GET /partner/payments/{partner_id}

Partner roles, own partner only. The Stripe Connect status (`none | pending | active | restricted`), `charges_enabled`, `payouts_enabled`, `disabled_reason`, and the terms: `fees_payer`, `commission_rate_pct`, `payout_delay_days`, `billing_missing`. When the partner bears the fees it pays the actual Stripe fee of each sale (ADR-110).

### POST /partner/payments/{partner_id}/onboarding · POST /partner/payments/{partner_id}/refresh

Open (or resume) Stripe's hosted onboarding → `{ url }`; re-read the account from Stripe on return.

### GET /partner/payments/{partner_id}/payouts

The partner's payouts, newest first: `[{ id, amount_cents, currency, order_count, status, failure_message, created_at }]` (ADR-108).

### GET /partner/payments/{partner_id}/invoices

NewHere's commission invoices and credit notes for the partner, newest first: `[{ id, kind: invoice | credit_note, period, number, commission_cents, payment_fee_cents, total_cents, currency, order_count, pdf_url, created_at }]` (ADR-109). `GET /partner/payments/{partner_id}` also returns `billing_missing: string[]` — the billing fields still needed before invoices can go out. The billing identity is edited through `PATCH /partner/profile/{partner_id}` (`billing_name`, `billing_address_line1`, `billing_postal_code`, `billing_city`, `billing_country`, `siren`, `vat_number`; SIREN = 9 digits, VAT = intra-EU format, `422 invalid_partner_profile` otherwise).

### PUT /admin/partners/{partner_id}/payment-terms

Admin. `{ fees_payer: "partner" | "newhere", commission_rate_pct?: number }` (audited).

### POST /webhooks/stripe/connect

Events of partners' connected accounts, signed with `STRIPE_CONNECT_WEBHOOK_SECRET`: `account.updated` (status), `payout.paid | payout.failed | payout.canceled` (payout status; a failed/canceled payout's sales are paid again by the next run), `checkout.session.completed` (forwarded to the platform handler).

### POST /internal/commission-invoices/run

Internal key. On the 1st (systemd timer `commission-invoices`): one Stripe invoice per partner for the fees kept on last month's sales (commission + payment fee, HT, + 20 % VAT), already settled (paid out of band); a credit note on the original invoice for sales refunded after invoicing whose fee was given back. Partners with incomplete billing details are skipped. Idempotent. Returns `{ invoices, credit_notes, skipped: [{ partner_id, name, missing | error }] }` (ADR-109).

### POST /internal/payouts/run

Internal key. Pays each partner the net of its paid, unrefunded, not-yet-paid-out sales whose date ended `PAYOUT_DELAY_DAYS` (7) ago or more — one Stripe payout per partner, idempotent. Partners without payouts enabled, or whose available balance doesn't cover the amount yet, are skipped and retried. Returns `{ paid: [...], skipped: [{ stripe_account_id, amount_cents, reason }] }`. Daily systemd timer (`partner-payouts`).

