# 02 - Functional Specs

## Authentication

### Requirements

- Users sign up with email and password or magic link.
- Auth is handled by self-hosted GoTrue (`supabase/auth`) on our own Postgres (ADR-039).
- No email verification at MVP (deferred). Phone is OTP-verified before WhatsApp (ADR-020).
- Frontend receives session tokens from GoTrue, then calls `POST /auth/sync` so FastAPI provisions the local `public.users` row (ADR-039).
- Frontend calls FastAPI with authenticated requests.
- FastAPI validates user identity and permissions.

### WhatsApp identity

- WhatsApp is not the primary authentication method.
- Users can associate a phone number with their account.
- Phone number can be used for WhatsApp notifications if user has opted in.

## RBAC and multi-tenancy

### Entities

- User
- Organization
- Organization member
- Role
- Partner
- Admin

### Roles

- user
- partner_member
- partner_admin
- admin
- super_admin

### Principle

All business operations go through FastAPI and are permission-checked there.

## User profile

Users can define:

- Name
- Bio
- Preferred categories (from the controlled taxonomy; drives filtering and recommendations)
- Interests (free-text tags; personalization signal feeding the embedding only, see ADR-019)
- Spoken languages (languages the user practices; a recommendation signal, distinct from the display language, see ADR-030)
- Location or city — at single-city launch the city is **not** user-chosen: it is the active city, auto-assigned and hidden from the UI (ADR-057). Per-domain selection comes with multi-city.
- Notification preferences
- Social visibility preferences (`matches_only` default | `never`) — gates the contact reveal
- Contact channels (phone, WhatsApp, Telegram, Instagram) — revealed to a match (ADR-024); blank = not shared
- Optional profile image

## Internationalization

See ADR-022.

- Supported locales: French, English, Spanish. The UI is fully localized.
- Each user sets a display language (`users.locale`); it drives the UI, the language content is shown in, and the language of every push (email and WhatsApp).
- Partner-authored content (events, offers, partner profiles) is translated automatically by an LLM worker on publish; scraped events are translated when an admin selects/approves them.
- Translations are pre-generated and stored in `content_translations`; the source text stays in the entity's `source_locale`. Reads fall back to the source language when a translation is missing or stale.
- Free-text in an admin offer broadcast is translated per recipient into their `locale` (see Offers broadcast).

## Events

### Event sources

- Admin-created events
- Partner-created events
- Scraped events

### Scraped events

Scraped events are never published automatically in the MVP.

Ingestion is a source-agnostic abstraction (ADR-036): any source feeds candidate events through a single normalized contract; a per-source-type adapter (`scraper` web today; `ics`/`api`/`manual` later) handles the source-specific `fetch → extract → normalize → emit`; sources are declared in a config-driven `sources` registry (activatable from the back-office). Everything downstream — LLM structuring, de-duplication, translation, admin review — is generic and never source-specific.

Flow:

```text
External event source
  -> Playwright/Crawl4AI
  -> Markdown/text extraction
  -> LLM structuring
  -> scraped_events table
  -> admin review
  -> events table if approved
```

### Duplicate detection

See ADR-029.

- The same event often appears on several sources. On ingestion, candidates are de-duplicated by embedding similarity (BGE-M3) after a pre-filter on city + a close date window, comparing title/description/venue.
- Above the threshold, the scraped event is flagged `duplicate_suggested` with `duplicate_of_event_id` and `similarity_score`; the admin confirms or rejects during the existing review (no auto-merge, consistent with ADR-009).
- A discarded duplicate is never hard-deleted: its `scraped_events` row is kept as `discarded_duplicate` with the matched event and score, and the discard is logged (a `job_logs` entry for automatic detection, an `admin_audit_logs` entry when an admin trashes it). Multiple sources for one event are represented by several `scraped_events` rows sharing `candidate_event_id`.

### Event fields

- Title
- Slug
- Description
- Start date/time
- End date/time
- Venue
- Address
- Price
- Categories (one or more, from the controlled taxonomy; one marked primary for display)
- Languages (spoken by organizers / at the event; recommendation signal, see ADR-030)
- Organizer
- Source
- Status
- Images

### Event statuses

Definition-level (the `events` row):

- draft
- pending_review
- published
- rejected
- archived

Each occurrence additionally has its own status (`scheduled` | `cancelled`) so a single date can be cancelled without ending the series.

### Recurring events and occurrences

See ADR-031.

- An event is a definition plus one or more dated occurrences. A non-recurring event has exactly one occurrence (auto-created); a recurring one carries a simple preset (weekly or monthly, until a date).
- Occurrences are generated over a bounded horizon (about 18-24 months) and a periodic job extends the window, so a long-running series never hits a hard end.
- Registration, capacity, check-in, attendance, participants and matching all operate on the occurrence, never the event. Shared content (title, description, pricing, languages, translations) lives once on the event.
- Editing the event definition applies to all occurrences (translations are regenerated). Cancelling a single occurrence (`status = cancelled`) produces the list of paid attendees to refund (from its tickets), logged in `admin_audit_logs`; refunds go through Stripe (ADR-031).
- One registration per person per occurrence: unique by account, and by email for anonymous (ADR-017).

### Category taxonomy

- A single controlled vocabulary of categories (DB-managed, stable slugs) is shared by events and user preferences. See ADR-019.
- An event carries one or more categories, with exactly one marked primary for display. Users pick one or more preferred categories.
- Categories are the filterable/matchable vocabulary; free-text interests only enrich the embedding.
- The scraping LLM maps an extracted event to known category slugs; unknown values fall to admin review rather than creating categories.

## Event recommendation

### Flow

```text
User profile
  -> embedding job
  -> profile vector in Qdrant
  -> candidate event retrieval
  -> reranking
  -> recommendation list
  -> optional notification
```

Recommendations are available **on demand** (`GET /recommendations/events`) and pushed as a **weekly
email digest**: an internal sweep (`POST /internal/recommendations/send`) pinged by a deploy-time
weekly cron emails each eligible user (active, has a city, email opt-in) their top recommended event,
localized (ADR-022), skipping anyone digested within the last few days (ADR-051). WhatsApp (approved
template, ADR-020) and native push are post-MVP.

### Rule

The LLM can explain a recommendation but must not be the only matching engine.

### Language signal

Event recommendations boost/filter on the overlap between a user's `spoken_languages` and the event's `languages` (ADR-030), so users are surfaced events held in a language they practice. This is independent of the display language (`users.locale`).

## Qdrant indexing

### Principle

Qdrant is a derived search index.

Source of truth:

```text
PostgreSQL
```

Derived index:

```text
Qdrant
```

### Indexed content

- Published events
- User profiles, only if needed for matching
- Knowledge-base documents, later

### Event collection payload

Stored alongside each event vector for filtering/boosting at retrieval (ADR-028):

- `event_id`
- `city_id` — tenant filter, always applied (ADR-013)
- `category_slugs`, `tags`
- `next_occurrence_at` and upcoming occurrence dates (ADR-031)
- `is_free` / price tier
- `source_locale` and languages
- `latitude` / `longitude`
- `source_type`, `published_at`

The user profile vector is used as a query (embedded on demand), not necessarily stored. (Note: the `remote` field from the reference diagram does not apply to NewHere and is dropped.)

### Embedding jobs

Every indexable record should track:

- embedding_status
- embedding_model
- last_embedded_at
- qdrant_collection
- qdrant_point_id

## Notifications

### Goal

Do not couple product logic to WhatsApp.

### Channels

- WhatsApp
- Email
- Push notifications, later
- In-app notifications

### Abstraction

FastAPI creates notification records. A notification worker or n8n workflow sends them through the selected channel.

### Providers

- WhatsApp: Twilio (BSP). Email: Brevo (transactional). See ADR-020.
- Providers are isolated behind the abstraction: `notification_deliveries.provider` and `provider_message_id` record which provider handled each send, so a provider can be swapped without touching product logic.
- Every push is rendered in the recipient's `locale` (ADR-022): templated notifications use the matching `message_templates` locale; free-text content is translated to the user's locale before sending.
- All channels (WhatsApp, email, in-app) ship at launch; the WhatsApp Meta/Twilio verification and template approvals are on the pre-launch critical path.

### Notification statuses

- pending
- sent
- failed
- skipped
- cancelled

## WhatsApp

### Use cases

- Event recommendation alert
- Event reminder
- Post-event participant prompt
- Offer reminder

### Constraints

- WhatsApp is a channel, not the product.
- Users must opt in. Opt-in is collected in NewHere (onboarding checkbox + phone), never inside WhatsApp; it must name WhatsApp and NewHere and be timestamped. Current state lives on `notification_preferences.whatsapp_enabled`, history on `consent_records` (ADR-015). There is no in-WhatsApp accept step; an opted-in user simply receives the message.
- Phone number is verified by OTP before WhatsApp sends (resolves the previously open phone-verification gap).
- Proactive (business-initiated) messages — reminders, recommendations — are outside the 24h service window, so each one must use a pre-approved message template. Free-form text is only allowed within 24h of a user-initiated message. NewHere therefore maintains a catalog of approved templates per notification type (see `message_templates`).
- Opt-out: a user replies STOP (handled by Twilio/Meta) or toggles off in-app, which sets `whatsapp_enabled = false` and records a withdrawal in `consent_records`.

## Event registration

Users register for a specific occurrence (date) of an event.

Registration fields:

- User
- Occurrence
- Status
- Visibility setting
- Attendance status

Statuses:

- registered
- cancelled
- attended
- no_show

### Check-in and attendance

See ADR-023.

- Each occurrence has a check-in QR (encodes `event_occurrences.checkin_code`). An attendee with an account scans it in the app to self-check-in; their registration becomes `attended` (`checkin_method = 'qr'`).
- The event admin can mark attendance manually (`checkin_method = 'manual'`). This is the only path for anonymous paid holders, who have no app session; their attendance is tracked on their `event_participants` row (access='paid', participant-first ADR-024).
- Attendance (`attended`) is what feeds the post-event match list (ADR-024): only checked-in participants appear, accounts and anonymous alike.
- After the post-event match prompt, an attendee can optionally rate the event (1-5), stored on `event_participants` (ADR-027); anonymous attendees can rate via their match-only access.

### Capacity and sold-out

- Each occurrence has an optional capacity (`event_occurrences.capacity`); `null` means unlimited.
- Seats taken are counted live per occurrence: one count of `event_participants` with `status='registered'` (free + paid, accounts + anonymous, same pool — participant-first, ADR-024).
- When `seats_taken >= capacity` the occurrence is sold out: registration and checkout are refused (free, subscriber, and public iframe alike).
- Only confirmed tickets are counted, so a brief oversell is possible under concurrent checkouts. This is accepted for MVP; no seat is held during checkout. See ADR-018.
- No waitlist in MVP (backlog).

## Social features

### MVP social scope

Post-event matching replaces the older friend-request model. See ADR-024.

- After an event, each attendee is **prompted** (« you can match now ») and gets the list of checked-in participants (ADR-023), excluding those whose privacy settings make them non-matchable and anyone they have blocked. **The prompt is triggered** either by the organizer (manage button) or automatically by a daily internal sweep of occurrences ended ≥ a delay (default 12h ≈ "the day after"); idempotent via `event_participants.prompted_at` (ADR-050).
- The attendee selects people to connect with and picks a relationship type per person: friend, pro, or romantic.
- A match is created when two participants selected each other (reciprocal, regardless of type); each then sees the type the other chose. A match triggers a WhatsApp + email notification to both, in each one's locale, **and reveals the other's hidden contact channels** — phone/WhatsApp/Telegram/Instagram for an account (gated by `social_visibility`; blank = not shared), or the email for an anonymous attendee. Surfaced in « Mes connexions » (`GET /matches`) and in the notification (ADR-024).
- Anonymous attendees (no account) appear in the list **only if they opted in** via a checkbox at registration/checkout (`match_opt_in`); when opted in they appear by name and can match through a post-event email magic link giving match-only access (scoped, bypasses the subscription gate). Anonymous match-notification = **email, FR** at MVP (ADR-050; channel/language refinement still open, `question-to-newhere.md`).
- Users can choose whether their attendance/profile is visible and whether they are matchable.

### Safety features

- Block user
- Report user
- Hide profile
- Disable social discovery

## Offers and promotions

### Offer types

- Local promotion
- Partner service
- Affiliate link

### MVP validation

No POS integration.

User shows offer screen to merchant. Merchant validates visually.

### Offer usage

Users can mark an offer as used.

Optional review (ADR-027):

- Rating (1-5)
- Comment

Stored on `offer_redemptions.rating/comment`, prompted after the user marks the offer as used.

### Offer broadcast

See ADR-026.

- A NewHere admin selects an offer and an audience and pushes it. Audience is all users, a manual checkbox subset, or filtered (city, preferred categories, language).
- Email: the admin's free text is sent, translated into each recipient's locale (ADR-022).
- WhatsApp: an approved "new offer" template is used (free text is not allowed proactively, ADR-020); a translated offer title/snippet + link fills the template variable.
- Each recipient gets a `notifications` row (`type = 'offer_broadcast'`); the send is audited in `offer_broadcasts`.

## Payments

Two payment domains must remain separated.

### User subscriptions (app access gate)

A user subscription is required to access the app. There is no free tier inside the app: an account without an active subscription cannot use recommendations, notifications, registration or social features. FastAPI enforces the access gate on every app endpoint.

- Two plans: monthly and 6-month (discounted ~20%); no free trial. See ADR-016.
- Payment is immediate at sign-up.

Tables:

- subscriptions
- subscription_events

### Event pricing

Each event (NewHere or partner) carries, in the back-office:

- a "free event" checkbox (`is_free`)
- a facial/public price (`price_cents`) when not free
- an optional subscriber discount in percent (`member_discount_pct`)

Pricing rules:

- Free event: users register directly, no payment.
- Paid event, subscribed user: pays `price_cents * (1 - member_discount_pct/100)` when a discount is set, otherwise the facial price.
- Paid event, anonymous user (iframe): always pays the facial price; no member discount applies.

### Event ticket payments

Used for paid event registration.

Tables:

- event_orders (the payment record; a paid admission is an `event_participants` row, ADR-024)
- payment_events

### Promo codes

See ADR-025.

- NewHere or a partner creates promo codes in the back-office, of two kinds: `account_signup` (discount on the subscription at sign-up) and `event_payment` (discount on an event ticket, usable by anonymous buyers).
- A code carries a discount in percent or fixed amount, an optional max number of uses, an optional validity window, and optional scoping to one event or city.
- Codes are NewHere-owned for attribution/usage tracking (affiliation), but the discount is applied at Stripe Checkout through a mirrored Stripe coupon; redemptions are recorded in `promo_code_redemptions`.
- A subscriber's `event_payment` promo stacks on top of the member discount (member-discounted price first, then the promo). Anonymous buyers have no member discount (not subscribers) and just get the promo off the facial price (ADR-025).

### Public embedded checkout (iframe)

A public, embeddable surface on the corporate site lets an anonymous visitor view an event and register/pay without an account. See ADR-017.

- The corporate site is WordPress; integration is iframe widgets rendered by NewHere (no native WP rendering for MVP). This replaces billetweb.
- The public surface is events-only for MVP; public browsing of Offers & Services and affiliate redirects are deferred.
- Anonymous orders use `event_orders.user_id = null`; anonymous admissions (free or paid) are `event_participants` rows with `user_id = null` (participant-first, ADR-024). Name + email are collected so the attendee can be checked in and appear in the match list.
- The public surface exposes only the event, never app/user data.
- Member discount never applies to anonymous checkout.

## Admin backoffice

The admin back-office and the partner dashboard are part of the same React app as the user app, role-gated and lazy-loaded (ADR-037); they are not separate deployments.

### Areas

- Users
- Events
- Sources (ingestion registry: enable/disable, configure, schedule)
- Scraped event review
- Partners
- Offers
- Payments
- Notifications
- Jobs and logs

## Partner dashboard

### Features

- Edit partner profile
- Create offers
- Create events
- View basic metrics
