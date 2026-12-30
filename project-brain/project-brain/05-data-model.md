# 05 - Data Model

## Principles

- PostgreSQL is the source of truth.
- Qdrant is derived and rebuildable.
- Stripe is external payment processor, but local payment state is stored.
- Notification state is stored independently from delivery channels.
- A city is the tenant boundary. Core business rows (users, events, partners, offers) carry a `city_id` and are scoped to a single city. See ADR-013.
- The `public` schema below is owned by Alembic, code-first from FastAPI's SQLAlchemy models (ADR-021). Self-hosted GoTrue owns the `auth` schema; `users.auth_user_id` references the GoTrue user id but that table is not migrated here (ADR-039).
- All timestamps are stored in UTC; display converts to the relevant city timezone (`cities.timezone`).

## Core tables

### cities

A city is the tenant. This table only holds launched cities, not a national gazetteer.

> The **active city** for a request is resolved server-side via `app/core/tenancy.get_current_city()` —
> config `ACTIVE_CITY_SLUG` today, the request **host** later (a future `cities.domain` column, one
> domain per city). At launch there is one active city, hidden from the UI; users/partners/content
> auto-assign to it (ADR-013/057).

- id uuid pk
- slug text unique            # "montpellier"
- name text                   # "Montpellier"
- country_code text           # "FR"
- latitude double             # city centre, for distance scoring
- longitude double
- timezone text               # "Europe/Paris", used for event date handling
- is_active boolean           # city open to the public
- created_at timestamp
- updated_at timestamp

### users

- id uuid pk
- auth_user_id uuid unique
- city_id uuid fk cities nullable   # home city / tenant
- email text
- phone text nullable                # contact channel revealed to a match (ADR-024)
- whatsapp text nullable             # contact channel revealed to a match
- telegram text nullable             # contact channel revealed to a match
- instagram text nullable            # contact channel revealed to a match
- display_name text
- avatar_url text nullable
- bio text nullable
- locale text                       # 'fr' | 'en' | 'es'; drives UI, content display and push language (ADR-022)
- status text                       # 'active' | 'suspended' (moderation, ADR-079) | 'anonymized' (GDPR, ADR-015)
- deleted_at timestamp nullable
- created_at timestamp
- updated_at timestamp
- adult_confirmed_at timestamp null  # « J'ai 18 ans ou plus », set when /auth/sync creates the account; null = pre-ADR-092 (ADR-092)
- terms_accepted_at timestamp null   # CGU + privacy accepted at creation (ADR-092)
- referral_partner_id uuid fk null   # first partner whose link brought the member; never overwritten (ADR-093)

### organizations

- id uuid pk
- name text
- type text
- created_at timestamp
- updated_at timestamp

### organization_members

Organization-scoped roles for partner members.

- id uuid pk
- organization_id uuid fk
- user_id uuid fk
- role text                  # 'partner_admin' | 'partner_member'
- created_at timestamp

### user_roles

Platform-level roles (NewHere staff). Plain `user` is implicit and has no row here.

- id uuid pk
- user_id uuid fk users
- role text                  # 'admin' | 'super_admin'
- city_id uuid fk cities nullable   # null = all cities; set = scoped to one city
- granted_by uuid fk users nullable
- created_at timestamp
- unique (user_id, role, city_id)

### partners

- id uuid pk
- organization_id uuid fk
- city_id uuid fk cities             # tenant
- name text
- description text
- source_locale text                 # authored language; other locales in content_translations (ADR-022)
- logo_url text nullable
- website_url text nullable
- ref_code text unique              # partner code, e.g. MARINA27: 4-8 letters of the name + 2 digits 2-9, never changed (ADR-111)
- type text default 'partenaire'    # 'partenaire' | 'city_connector' (ADR-111)
- verified_at timestamp nullable    # « Vérifié » badge, granted by an admin
- verified_by uuid fk users nullable
- status text                       # 'active' | 'suspended' | 'archived' (ADR-111). « À inviter » / « Invité » / « Actif » are derived for active partners from invitations and members
- suspended_at timestamp nullable
- archived_at timestamp nullable
- created_at timestamp
- updated_at timestamp

### partner_invitations

Back-office onboarding: a NewHere admin invites someone to manage a partner's organization via a token magic link (optionally emailed). Accepting creates the `organization_members` row.

- id uuid pk
- organization_id uuid fk organizations
- partner_id uuid fk partners nullable
- email text nullable             # null = open link; set = bound to this email
- role text                       # 'partner_admin' | 'partner_member'
- token text unique
- status text                     # 'pending' | 'accepted' | 'revoked'
- invited_by uuid fk users nullable
- accepted_by uuid fk users nullable
- expires_at timestamp
- created_at timestamp
- accepted_at timestamp nullable
- reminded_at timestamp nullable  # last reminder (ADR-111)
- cancelled_at timestamp nullable # cancelled by an admin (status → revoked). Invitations are kept, never deleted

### user_profiles

- user_id uuid pk fk
- interests jsonb                    # free-text tags; embedding signal only, not used for hard filtering (ADR-019)
- spoken_languages text[]            # languages the user practices; recommendation signal, distinct from users.locale (ADR-030)
- social_visibility text
- allow_contact_requests boolean
- arrival_situation text null        # considering | planning | arrived (ADR-090)
- arrival_month date null           # 1st of the arrival month, Q1 (ADR-091); arrival status is computed from it, never stored
- situations text[]                  # Q2: student|employee|self_employed|job_seeker|family (ADR-091)
- districts text[]                   # Q3: Montpellier districts / Métropole communes, or {unknown} (ADR-091)
- districts_skipped boolean          # Q3 « Passer » (ADR-091)
- priority_needs text[]              # Q5, ≤3, unordered: housing|paperwork|health|mobility|employment|social|other (ADR-091)
- situation_other / priority_needs_other text NULL   # free text behind « Autre » (ADR-101)
- answer_sources jsonb               # {question_key: onboarding_a1|activation_b1|matching_b3|profile} (ADR-091)
- onboarding_completed_at timestamp null  # first time all 5 questions answered/skipped (ADR-091)
- shared_contact_channels text[]     # subset of email|phone|whatsapp|telegram|instagram revealed to matches; default {phone,whatsapp,telegram,instagram} (ADR-090)
- created_at timestamp
- updated_at timestamp

### Porte B guest columns (ADR-093)

- `partners.ref_code` text unique — tracking code of the partner's shared links (`?ref=`). Readable format since ADR-111 (the hex codes were replaced; old links no longer resolve). Matched without case or spaces; a suspended or archived partner's code is ignored
- `event_orders` and `event_participants` gain: `locale` text (default fr), `ref_partner_id` uuid fk null,
  `adult_confirmed_at` / `terms_accepted_at` timestamp null (18+ and CGV ticked at the guest purchase)

### event_waitlist

« Prévenez-moi » on a sold-out occurrence (ADR-093).

- id uuid pk
- occurrence_id uuid fk
- email text                         # lower-cased; unique with occurrence_id
- locale text
- ref_partner_id uuid fk null
- notified_at timestamp null
- created_at / updated_at timestamp

### user_profiles — B3 matching fields (ADR-095)

- match_context text null              # friend | pro | both
- matching_consent_at timestamp null   # explicit matching consent, distinct from the CGU

### journey_messages

Arrival-journey reminders sent (ADR-094): dedup + one message per person per 24 h.

- id uuid pk
- code text                          # M2 | M3 | M5 | M6 | WAITLIST | M6_OPTOUT (ADR-096)
- recipient text                     # lower-cased email
- user_id uuid fk null
- occurrence_id uuid fk null
- sent_at timestamp

### purchase_link_codes

« Je ne trouve pas mon billet » (ADR-092): proves ownership of a guest-purchase email.

- id uuid pk
- user_id uuid fk                    # owner (RLS-ready)
- email text                         # lower-cased purchase email
- code_hash text                     # HMAC of the 6-digit code; the code itself is never stored
- attempts int                       # ≥5 → code_too_many_attempts
- expires_at timestamp               # created_at + 15 min
- used_at timestamp null             # single use
- created_at / updated_at timestamp

### beta_survey_responses

Beta-only intake questionnaire (ADR-090). No longer filled since ADR-112; past answers kept.

- id uuid pk
- user_id uuid fk unique             # owner (RLS-ready)
- city_id uuid fk null               # tenant (RLS-ready)
- answers jsonb                      # free-form questionnaire answers
- created_at timestamp
- updated_at timestamp

> Notification opt-ins live only on `notification_preferences` (single source of truth, ADR-020); the former `*_opt_in` booleans here are removed to avoid duplication.

## Taxonomy

A single controlled vocabulary of categories is shared by events and user preferences; it is the filterable/matchable taxonomy. Free-text `interests` are a separate, embedding-only signal (see `user_profiles`). See ADR-019.

### categories

Admin-managed, seeded. Flat (no parent/child for MVP). Stable `slug` is the join/match key; scraped events map to a known slug or fall to admin review.

- id uuid pk
- slug text unique            # "concert", "networking", "outdoor"
- label text                  # display label
- is_active boolean
- sort_order int nullable      # display ordering
- created_at timestamp
- updated_at timestamp

### event_categories

Many-to-many between events and categories. Exactly one row per event has `is_primary = true` (the display category); all rows are used for filtering and matching.

- id uuid pk
- event_id uuid fk events
- category_id uuid fk categories
- is_primary boolean
- unique (event_id, category_id)

### user_category_preferences

A user's preferred categories (replaces the old free-text `preferred_categories`). Drives filtering and recommendation candidate retrieval.

- id uuid pk
- user_id uuid fk users
- category_id uuid fk categories
- created_at timestamp
- unique (user_id, category_id)

## Event tables

An event is a **definition** (shared, translated once) plus one or more dated **occurrences**. A non-recurring event has exactly one occurrence (auto-created). Registration, capacity, check-in, participants and matching all key off the occurrence, never the event (ADR-031).

### events

Definition / shared data. Venue and pricing default here; date and capacity live on the occurrence.

- id uuid pk
- city_id uuid fk cities             # tenant
- partner_id uuid nullable fk
- title text
- slug text unique                   # accents transliterated, never dropped (ADR-078)
- previous_slug text nullable idx    # the slug this event used to answer to; keeps already-shared links resolving after a re-slug (ADR-078)
- description text
- source_locale text                 # language the title/description are authored in; other locales live in content_translations (ADR-022)
- languages text[]                   # languages spoken by organizers / at the event; recommendation signal (ADR-030)
- venue_name text nullable           # default venue for the occurrences
- address text nullable
- latitude double nullable           # exact venue, for distance scoring
- longitude double nullable
- is_free boolean                    # back-office "free event" checkbox
- price_cents int nullable           # facial/public price, when not free
- member_discount_pct int nullable   # 0-100; subscriber price = price_cents * (1 - pct/100)
- presale_price_cents int nullable   # early-bird price; applies only while cheaper and before presale_until (ADR-085)
- presale_until timestamp nullable   # end of the early-bird window
- currency text nullable
- recurrence_type text               # 'none' | 'weekly' | 'monthly' (ADR-031)
- recurrence_until timestamp nullable # generate occurrences up to this date (capped by the horizon)
- status text                        # definition lifecycle: draft | pending_review | published | rejected | archived
- is_featured boolean                 # privileged first-party prominence (ADR-048); staff-only
- source_type text
- source_url text nullable
- created_at timestamp
- updated_at timestamp
- published_at timestamp nullable

> Images: an event carries multiple images via the generic `images` table (no single `image_url`).

### event_occurrences

One dated instance of an event. Every event has at least one (ADR-031). Carries the per-date capacity and check-in, and is the target of registrations/tickets/participants/matches.

- id uuid pk
- event_id uuid fk events
- start_at timestamp
- end_at timestamp nullable
- capacity int nullable               # max seats for this date; null = unlimited. Sold-out is computed, see ADR-018
- checkin_code text nullable          # encoded in this occurrence's check-in QR; scanned by attendees (ADR-023)
- status text                         # 'scheduled' | 'cancelled' (a single date can be cancelled without ending the series)
- created_at timestamp
- updated_at timestamp

### sources

Config-driven registry of ingestion sources (ADR-036). Adding a source = a row (+ an adapter if a new type/site).

- id uuid pk
- name text
- type text                  # 'scraper' | 'ics' | 'api' | 'manual'
- adapter_key text           # adapter implementation handling this source
- city_id uuid fk cities nullable
- config jsonb               # adapter-specific: URLs, selectors, auth, pagination…
- schedule text nullable     # cron/interval used by n8n to trigger runs
- is_active boolean
- last_run_at timestamp nullable
- created_at timestamp
- updated_at timestamp

### scraped_events

- id uuid pk
- source_id uuid fk sources nullable  # which registered source produced it (ADR-036)
- source_url text
- raw_title text
- raw_content text
- extracted_json jsonb
- candidate_event_id uuid nullable    # the event this would become if approved
- review_status text
- duplicate_status text               # 'unique' | 'duplicate_suggested' | 'discarded_duplicate'
- duplicate_of_event_id uuid fk events nullable   # the existing event it duplicates
- similarity_score float nullable     # cosine score that triggered the suggestion (ADR-029)
- created_at timestamp
- reviewed_at timestamp nullable
- reviewed_by uuid nullable

### event_participants (the single admission + attendance table)

Participant-first (ADR-024 amendment): one row per attendee per occurrence — **free or paid, account or
anonymous** — created at registration (free) or at payment (paid), NOT only at check-in. This is the
canonical attendance record AND the matching identity. (`event_registrations` and `event_tickets` are
removed; payment lives on `event_orders`.)

- id uuid pk
- occurrence_id uuid fk event_occurrences   # admission is for one date (ADR-031)
- user_id uuid fk users nullable      # null = anonymous (public surface, ADR-017)
- display_name text                   # account display_name or the holder name given at checkout
- email text nullable                 # contact for anonymous (notifications, cancellation, match)
- access text                         # 'free' | 'paid'
- is_matchable boolean                # appear in the match list (opt-in checkbox / privacy, ADR-024)
- visibility text
- status text                         # 'registered' | 'cancelled' (frees capacity)
- attendance_status text              # 'registered' | 'attended' | 'no_show'
- checked_in_at timestamp nullable
- checkin_method text nullable        # 'qr' | 'manual' (ADR-023)
- qr_code text nullable               # paid admission deliverable
- prompted_at timestamp nullable      # post-event "you can match" prompt sent (dedup, ADR-050)
- event_rating int nullable           # optional 1-5 rating after the post-event prompt (ADR-027)
- event_rating_comment text nullable
- created_at / updated_at timestamp
- unique (occurrence_id, user_id)     # one admission per account per date (blocks double-attendance)
- unique (occurrence_id, email)       # one per email per date (anonymous idempotency)

Matching is post-event: rows exist from registration/purchase, so matching/listing/rating/prompt queries
filter `attendance_status = 'attended'`.

### Capacity counting

When an occurrence's `capacity` is set, seats taken are counted live per occurrence (not stored): one count
of `event_participants` with `status = 'registered'` (free + paid, accounts + anonymous, same pool).
Sold-out is `seats_taken >= occurrence.capacity`. Confirmed admissions only (pending paid orders don't hold
a seat), so a small oversell is possible under simultaneous checkouts; accepted for MVP. See ADR-018.

## Social tables

### match_intents

A participant's intent to connect with another at the same occurrence.

- id uuid pk
- occurrence_id uuid fk event_occurrences
- from_participant_id uuid fk event_participants
- to_participant_id uuid fk event_participants
- relationship_type text              # 'friend' | 'pro' | 'romantic'
- created_at timestamp
- unique (occurrence_id, from_participant_id, to_participant_id)

### matches

A reciprocal pair, created when two intents mirror each other. Match is type-agnostic; each side's chosen type is kept and shown to both (ADR-024). Creation triggers a WhatsApp + email notification to both, in each one's locale.

- id uuid pk
- occurrence_id uuid fk event_occurrences
- participant_a_id uuid fk event_participants
- participant_b_id uuid fk event_participants
- type_a text                         # type a expressed toward b
- type_b text                         # type b expressed toward a
- status text                         # 'matched' | 'closed'
- matched_at timestamp
- created_at timestamp
- unique (occurrence_id, participant_a_id, participant_b_id)

### match_access_tokens

Match-only access for anonymous attendees, delivered by a post-event email magic link. Scoped to the matching surface only and bypasses the subscription gate (ADR-024).

- id uuid pk
- token text unique
- event_participant_id uuid fk event_participants
- email text
- expires_at timestamp
- created_at timestamp

### user_blocks

- id uuid pk
- blocker_id uuid fk users
- blocked_id uuid fk users
- created_at timestamp

### user_reports

- id uuid pk
- reporter_id uuid fk users
- reported_user_id uuid fk users
- reason text
- details text nullable
- status text                        # open | reviewed
- resolution text nullable           # dismiss | warn | suspend — how a moderator closed it (ADR-079)
- resolution_note text nullable
- resolved_by_id uuid nullable fk users
- resolved_at timestamp nullable
- created_at timestamp

## Offers and partners

### offers

- id uuid pk
- partner_id uuid fk partners nullable   # NULL = NewHere first-party offer (ADR-048)
- city_id uuid fk cities             # tenant; from the partner, or explicit for a NewHere offer
- title text
- description text
- source_locale text                 # authored language; other locales in content_translations (ADR-022)
- offer_type text                    # local_promotion | partner_service | affiliate_link (ADR-046); affiliate_link is staff-only (ADR-075)
- price_cents int nullable           # facial price a non-member pays; display-only, EUR (ADR-075)
- discount_pct int nullable          # member discount % applied to price_cents (ADR-075)
- gift_text text nullable            # free gift offered to members, if any
- affiliate_url text nullable        # destination of an affiliate_link offer; staff-set (ADR-075)
- status text                        # draft | published | archived (ADR-046)
- is_featured boolean                 # privileged first-party prominence (ADR-048); staff-only
- starts_at timestamp nullable
- ends_at timestamp nullable
- published_at timestamp nullable    # stamped on first publish (ADR-046)
- created_at timestamp
- updated_at timestamp

partner_id is the owning partner, or NULL for a NewHere first-party offer (ADR-048); city_id is the
tenant scope — denormalized from the partner, or supplied explicitly for a NewHere offer.

> **Deferred — cross-city / global offers (ADR-057):** an offer visible in all present *and future*
> cities will be expressed by an `is_global boolean` flag (city_id stays = the origin city, so the
> tenant invariant holds; listing = `city_id ∈ allowed OR is_global`), gated by a special capability
> (NewHere admin / a "national" partner role). Not built yet.

### offer_redemptions

A member marking an offer as used. `UNIQUE(offer_id, user_id)` makes redemption idempotent (ADR-046).

- id uuid pk
- offer_id uuid fk
- user_id uuid fk
- status text                        # redeemed
- redeemed_at timestamp nullable
- rating int nullable                # optional 1-5 (ADR-027)
- comment text nullable
- created_at timestamp
- unique (offer_id, user_id)

### offer_broadcasts

Back-office push of an offer to a selected audience (ADR-026). Email carries the admin's free text (translated per recipient); WhatsApp uses an approved template with a translated variable. Each recipient gets a `notifications` row (`type = 'offer_broadcast'`).

- id uuid pk
- offer_id uuid fk offers
- created_by uuid fk users
- channel text                # 'email' | 'whatsapp'
- email_body text nullable     # free text in source locale, for the email channel
- email_body_locale text nullable
- template_id uuid fk message_templates nullable   # for the whatsapp channel
- audience_filter jsonb        # { scope:'all'|'manual', user_ids?, city_id?, categories?, locale? }
- recipient_count int
- status text                  # 'draft' | 'sending' | 'sent' | 'failed'
- created_at timestamp
- updated_at timestamp

## Payments

### subscriptions

- id uuid pk
- user_id uuid fk
- stripe_customer_id text
- stripe_subscription_id text
- status text                         # 'incomplete' | 'active' | 'canceled' (terminal, ADR-059)
- plan text                          # 'monthly' | 'semiannual' (ADR-016)
- current_period_start timestamp
- current_period_end timestamp
- cancel_at_period_end boolean default false   # cancel-at-period-end: access until period end, no renewal (ADR-059)
- canceled_at timestamp                        # when the user requested cancellation (ADR-059)
- created_at timestamp
- updated_at timestamp

### subscription_events

- id uuid pk
- subscription_id uuid fk
- stripe_event_id text unique
- event_type text
- payload jsonb
- created_at timestamp

### event_orders (the payment record for a paid admission)

The PAYMENT row only; attendance/check-in/QR live on `event_participants` (participant-first, ADR-024).
On payment completion the order materializes the paid participant and links it via `participant_id`.

- id uuid pk
- user_id uuid nullable fk
- email text nullable                # guest email / receipt for anonymous orders (ADR-017)
- holder_name text nullable          # attendee name at checkout → the participant's display_name
- match_opt_in boolean               # carried to the participant on completion
- occurrence_id uuid fk event_occurrences   # order is for one date (ADR-031)
- participant_id uuid fk event_participants nullable   # set on payment success
- stripe_checkout_session_id text nullable
- stripe_payment_intent_id text nullable   # the handle a refund is issued against (ADR-073)
- stripe_refund_id text nullable     # provider refund reference; set only when money really moved (ADR-088)
- stripe_account_id text nullable    # partner connected account the sale is paid out to (destination charge, ADR-106); null = NewHere only
- application_fee_cents int nullable # what NewHere keeps on that sale: commission + estimated Stripe fee (application fee, ADR-104/106)
- application_fee_kept bool nullable  # refunded partner sale: true = partner caused it, NewHere kept its fee; false = given back (ADR-107)
- payout_id uuid fk partner_payouts.id nullable  # the payout this sale was paid out in; null = not yet (ADR-108)
- refund_payout_id uuid fk partner_payouts.id nullable  # the payout this sale's refund was deducted from; null = not netted yet (ADR-108)
- commission_cents int nullable     # NewHere commission on this sale, HT (ADR-109)
- payment_fee_cents int nullable    # flat payment fee, HT; 0 when NewHere bears the fees (ADR-109)
- paid_at timestamptz nullable      # when the payment completed (invoice month)
- stripe_fee_cents int nullable     # Stripe's actual processing fee on the sale (ADR-110)
- payment_fee_settled_at timestamptz nullable  # when NewHere's fee was trued up to it; before, payment_fee_cents is the cap held
- commission_invoice_id uuid fk partner_invoices.id nullable      # the monthly invoice carrying its fee (ADR-109)
- commission_credit_note_id uuid fk partner_invoices.id nullable  # the credit note that gave it back after a refund
- refunded_at timestamp nullable
- status text                        # 'pending' | 'paid' | 'refunded'
- amount_cents int
- currency text
- created_at / updated_at timestamp

(`event_tickets` is removed — a paid attendee is an `event_participants` row with `access='paid'`.)

### partner_payouts (a partner's sales paid out to its bank, ADR-108)

- id uuid pk
- partner_id uuid fk partners.id
- city_id uuid fk cities.id          # tenant
- stripe_account_id text            # the partner's connected account
- stripe_payout_id text unique nullable
- amount_cents int                  # net of the sales covered (amount paid − NewHere's application fee)
- currency text default 'eur'
- order_count int
- status text                       # pending | paid | failed | canceled (Connect payout.* webhooks)
- failure_message text nullable
- created_at, updated_at timestamptz

### partner_invoices (NewHere → partner commission invoices and credit notes, ADR-109)

- id uuid pk
- partner_id uuid fk partners.id
- city_id uuid fk cities.id          # tenant
- kind text                         # invoice | credit_note
- period text                       # YYYY-MM: the sales month (invoice) or the run month (credit note)
- stripe_invoice_id text nullable   # the Stripe invoice (a credit note: the invoice it credits)
- stripe_credit_note_id text nullable
- number text nullable              # Stripe's legal number
- commission_cents int, payment_fee_cents int  # HT lines
- total_cents int                   # TTC (with VAT)
- currency text, order_count int
- pdf_url text nullable             # Stripe-hosted PDF
- created_at, updated_at timestamptz

`partners` also gains the billing identity: `billing_name`, `billing_address_line1`, `billing_postal_code`, `billing_city`, `billing_country` (ISO-2), `siren` (9 digits), `vat_number` (intra-EU, required when `vat_regime = assujetti`), `stripe_customer_id` (the partner as a Stripe Customer on NewHere's account) — ADR-109.

### payment_events

- id uuid pk
- stripe_event_id text unique
- event_type text
- payload jsonb
- processed_at timestamp nullable
- created_at timestamp

### promo_codes

Partner- or NewHere-owned discount codes. NewHere owns attribution/usage; the discount is applied at Stripe Checkout via a mirrored coupon (ADR-025). `stripe_coupon_id` is populated by `create_promo` (a failed mirror blocks activation, ADR-058).

> **VAT (ADR-058):** no tax columns. VAT is applied at Checkout via a **manual Stripe Tax Rate** (id in
> `STRIPE_TAX_RATE_ID`, inclusive/TTC) attached to line items — not Stripe Tax, no HT/TTC fields, no
> custom invoicing. Amounts (`events.price_cents`, `event_orders.amount_cents`, subscription Price)
> stay TTC; Stripe back-computes the VAT share. A reduced rate per product is a deferred extension.

- id uuid pk
- code text unique
- kind text                  # 'account_signup' | 'event_payment' | 'offer_redemption' (ADR-085)
- owner_partner_id uuid fk partners nullable   # null = NewHere
- city_id uuid fk cities nullable              # optional tenant scope
- discount_type text         # 'percent' | 'amount'
- discount_value int         # percent 0-100, or amount in cents
- currency text nullable     # required when discount_type = 'amount'
- event_id uuid fk events nullable             # event_payment: null = any event, set = one event
- offer_id uuid fk offers nullable             # offer_redemption: the partner's own service/product (ADR-085)
- max_uses int nullable      # null = unlimited
- used_count int
- stripe_coupon_id text nullable               # mirrored Stripe coupon / promotion code
- valid_from timestamp nullable
- valid_until timestamp nullable
- status text                # 'active' | 'disabled'
- created_by uuid fk users nullable
- created_at timestamp
- updated_at timestamp

### promo_code_redemptions

Usage trail and affiliation attribution. `user_id` is null for anonymous event-payment use.

- id uuid pk
- promo_code_id uuid fk promo_codes
- user_id uuid fk users nullable
- subscription_id uuid fk subscriptions nullable   # account_signup
- event_order_id uuid fk event_orders nullable     # event_payment
- offer_redemption_id uuid fk offer_redemptions nullable  # offer_redemption (ADR-085)
- redeemed_at timestamp
- created_at timestamp

## Notifications

### notification_preferences

- user_id uuid pk fk
- whatsapp_enabled boolean
- email_enabled boolean
- push_enabled boolean
- in_app_enabled boolean
- created_at timestamp
- updated_at timestamp

### message_templates

Catalog of approved templates. Proactive WhatsApp messages must reference an approved template (ADR-020); email templates are tracked here too for consistency.

- id uuid pk
- key text                   # notification type, e.g. 'event_reminder'
- channel text               # 'whatsapp' | 'email'
- provider text              # 'twilio' | 'brevo'
- provider_template_ref text # Twilio ContentSid / Meta template name / Brevo template id
- locale text
- status text                # 'draft' | 'submitted' | 'approved' | 'rejected'
- created_at timestamp
- updated_at timestamp
- unique (key, channel, locale)

### notifications

- id uuid pk
- user_id uuid fk
- type text
- channel text
- status text
- title text
- body text
- payload jsonb
- scheduled_for timestamp nullable
- sent_at timestamp nullable
- failed_at timestamp nullable
- error_message text nullable
- created_at timestamp

### notification_deliveries

- id uuid pk
- notification_id uuid fk
- channel text
- provider text
- provider_message_id text nullable
- status text
- payload jsonb
- created_at timestamp
- updated_at timestamp

## Embeddings

### embedding_jobs

- id uuid pk
- entity_type text
- entity_id uuid
- status text
- embedding_model text
- qdrant_collection text
- qdrant_point_id text nullable
- error_message text nullable
- created_at timestamp
- started_at timestamp nullable
- completed_at timestamp nullable

### indexed_entities

- id uuid pk
- entity_type text
- entity_id uuid
- embedding_model text
- qdrant_collection text
- qdrant_point_id text
- last_embedded_at timestamp
- source_updated_at timestamp

## Internationalization

### content_translations

Derived translations of partner/scraped content into the supported locales (fr/en/es). The source columns on `events`/`offers`/`partners` hold the original (`source_locale`); rows here hold the other locales. Pre-generated by an LLM worker on publish/approval (ADR-022); `status = 'pending'` rows are the work queue.

- id uuid pk
- entity_type text           # 'event' | 'offer' | 'partner'
- entity_id uuid
- field text                 # 'title' | 'description' | ...
- locale text                # target locale
- text text
- source text                # 'llm' | 'human'
- model text nullable        # e.g. 'mistral-small'
- status text                # 'pending' | 'done' | 'failed'
- error_message text nullable
- source_updated_at timestamp # source field version translated, to detect staleness
- created_at timestamp
- updated_at timestamp
- unique (entity_type, entity_id, field, locale)

## Media

### images

Generic image storage so events/offers can carry several images (cover + gallery). Files live in MinIO/S3 object storage (ADR-039); this table holds references (URLs) and ordering.

- id uuid pk
- entity_type text           # 'event' | 'offer'
- entity_id uuid
- url text
- is_cover boolean
- sort_order int
- created_at timestamp

## Operational logs

### job_logs

Implemented (ADR-068). Append-only operational job log; ORM attribute is `meta` (the DB column
stays `metadata`, reserved by SQLAlchemy). First writer: the ingestion runner, one `started` + one
`finished` row per scrape run (`job_type='scrape'`, `meta` = source name + candidate count); read by
the admin activity feed (`GET /admin/activity`).

- id uuid pk
- job_type text                # 'scrape'
- job_id text nullable          # correlate started/finished of one run
- status text                  # 'started' | 'finished' | 'failed'
- message text nullable
- metadata jsonb
- created_at timestamp

### webhook_logs

- id uuid pk
- provider text
- event_type text
- payload jsonb
- status text
- created_at timestamp

### admin_audit_logs

Implemented (ADR-031). Append-only; the ORM attribute is `meta` (the DB column stays `metadata`,
which is reserved by SQLAlchemy's declarative base). First writer: occurrence cancellation (the
refund list is stored in `metadata`).

- id uuid pk
- admin_user_id uuid fk users
- action text
- entity_type text
- entity_id uuid nullable
- metadata jsonb
- partner_id uuid fk partners nullable, indexed  # the partner concerned (ADR-111), read by its « Historique » tab
- before jsonb nullable                          # changed values before / after (ADR-111)
- after jsonb nullable
- created_at timestamp

## Privacy and compliance

### consent_records

Append-only consent history. The boolean opt-ins on `notification_preferences` hold current state; this table holds the audit trail of who consented to what, when, under which policy version.

- id uuid pk
- user_id uuid fk users
- consent_type text          # 'terms' | 'privacy' | 'whatsapp' | 'email' | 'push'
- action text                # 'granted' | 'withdrawn'
- policy_version text nullable
- source text                # 'onboarding' | 'settings' | 'admin'
- created_at timestamp

### account_deletion_requests

Audit trail of erasure requests. Deletion is immediate anonymization (ADR-015), so `requested_at` and `completed_at` are normally close.

- id uuid pk
- user_id uuid fk users
- status text                # 'requested' | 'completed'
- requested_at timestamp
- completed_at timestamp nullable
- reason text nullable


## Offer wizard (ADR-102)

- partners: + legal_form text NULL, vat_regime text NULL (assujetti | franchise | exonere)
- events, offers: + kind, payment_mode (free | app | onsite), vat_rate NULL (override), attested_at, details JSONB
- offers: + price_max_cents int NULL (indicative range)
- event_tariffs: id, event_id → events, name, price_cents, starts_at NULL, ends_at NULL, sort_order
- offer_drafts: id, city_id, partner_id NULL (NULL = New Here), author_id, state JSONB, status (draft | submitted), result_type, result_id, submitted_at


## Legal versions and partner documents (ADR-103)

- legal_documents: id, kind (cgu | cgv | privacy), version (unique per kind), title, url, summary, requires_reacceptance, published_by, published_at
- legal_acceptances: id, document_id → legal_documents, user_id NULL, email NULL, context (signup | guest | reaccept), accepted_at
- partner_documents: id, partner_id, event_id NULL, offer_id NULL, kind (cgv | image_rights | other), title, url (PDF), created_at
