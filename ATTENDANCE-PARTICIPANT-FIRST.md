# Attendance refactor — participant-first (ADR-024 amendment)

Status: **done** (2026-06-12). Migration `3cd4fca81aad`. This is the dedicated write-up of the schema
change; the canonical decision lives in `project-brain/project-brain/09-decisions.md` (ADR-024 amendment)
and the table shapes in `05-data-model.md`.

## Why

Attendance used to live in **three** tables:

- `event_registrations` — free attendance (account + anonymous).
- `event_tickets` — paid attendance, **duplicating** the same `attendance_status` / check-in / `holder_name`
  / `match_opt_in` fields.
- `event_participants` — a **derived** row, created **only at check-in**, that matching pointed to.

Consequences of that shape:

- A **paid buyer was invisible**: nothing wired `event_tickets` into self check-in, the organizer view, or
  the participant/matching layer — only registrations were. So a paid attendee couldn't check in, didn't
  show in the manage view, never became a participant, and got no post-event match prompt.
- **Duplication** of attendance/check-in/opt-in across two tables → easy to update one and forget the other
  (exactly what happened).
- **Double-attendance** was possible (free-register *and* buy a ticket for the same occurrence).

## The model now (2 tables)

`event_participants` is **the single admission + attendance record** — one row per attendee per occurrence,
**free or paid, account or anonymous**, created at **registration (free)** or at **payment (paid)**, not at
check-in. `event_orders` stays as the **payment record** only. `event_registrations` and `event_tickets`
are **dropped**.

```
                      ┌─────────────────────────────────────────────┐
  free register  ───▶ │ event_participants  (THE admission record)  │
  (account/anon)      │  occurrence_id, user_id?, display_name,      │
                      │  email?, access('free'|'paid'),              │
  paid checkout ───┐  │  is_matchable, status('registered'|          │
  (account/anon)   │  │  'cancelled'), attendance_status, check-in,  │
                   │  │  qr_code, prompted_at, rating                │
                   │  │  UNIQUE(occurrence,user_id)+(occurrence,email)│
                   │  └───────────────▲─────────────────────────────┘
                   │                  │ participant_id (set on payment)
                   └─▶ event_orders ──┘  (payment only: amount, currency,
                       status('pending'|'paid'|'refunded'), stripe_*,
                       holder_name, match_opt_in, email)
```

Key properties:

- **`access`** ('free'|'paid') is the discriminator. A free admission has no order; a paid admission has an
  `event_orders` row pointing back via `participant_id`.
- **`UNIQUE(occurrence_id, user_id)` + `UNIQUE(occurrence_id, email)`** make double-attendance structurally
  impossible.
- **`email` lives on the participant** → anonymous notifications/match links read it directly.

## Lifecycle

| Action | Result |
| --- | --- |
| Free register (account) | `EventParticipant(access='free')`; idempotent on `(occurrence,user_id)`; reactivate if cancelled. Blocked if the event is **paid** (`event_not_free`). |
| Free register (anonymous, iframe) | `EventParticipant(access='free', user_id=null)`; idempotent on `(occurrence,email)`. |
| Paid checkout | `EventOrder(status='pending')` carrying `holder_name`/`match_opt_in`. No participant yet. |
| Payment success (`complete_order`, stub or webhook) | Creates `EventParticipant(access='paid', qr_code=…)`, sets `order.status='paid'` + `order.participant_id`. Idempotent. |
| Cancel registration | `participant.status='cancelled'` (free only; paid is refunded via the organizer). |
| Self check-in (QR) | Find the user's participant (free or paid), set `attended` + `checkin_method='qr'`. |
| Admin mark attendance | `mark_attendance(participant_id, status)`. |
| Opt in/out of matching | Per event, free or paid: `match_opt_in` at register/checkout, or `POST /occurrences/{id}/matchable {opt_in}` any time (sets `is_matchable`). |
| Cancel occurrence | Refund list = paid `event_orders` → `refunded`; cancel all participants; notify (participant carries user_id/email). |

## The one real risk — matching now filters `attended`

Before, participant rows existed **only** for attended people, so matching queries never filtered on
attendance. Now participants exist **from registration/purchase**, so every matching/listing/rating/prompt
query adds `attendance_status = 'attended'` (matching stays **post-event**, ADR-024). The 6 spots in
`app/services/matching.py`:

1. `_caller_participant` · 2. `_others_of` · 3. `send_match_prompts` · 4. `due_occurrences_for_prompt`
· 5. `create_intent_for_participant` (target validation) · 6. `rate_event`.

`sync_participant_on_attendance` was **deleted** (the participant already exists; check-in just mutates the
row). `_participant_email` now returns `participant.email`.

## What changed in code (map)

- **Models**: `participant.py` (new shape), `payment.py` (drop `EventTicket`, enrich `EventOrder`), deleted
  `registration.py`, `models/__init__.py`.
- **Write flows**: `services/registration.py` (free + check-in + `is_free` guard), `services/public.py`
  (anonymous free), `services/tickets.py` (`create_ticket_order` order-only, `complete_order` makes the
  participant).
- **Presence**: `services/capacity.py` (one count), `services/checkin.py` (manage view + mark by
  `participant_id`), `services/occurrences.py` (cancel → refund from orders, notify from participants).
- **Matching**: `services/matching.py` (attended filters + simplifications).
- **Cross-cutting**: `services/account.py` (RGPD export/anonymize), `admin_metrics.py`, `admin_payments.py`
  (refunds from `event_orders`; gross = `paid`+`refunded`, net = gross − refunded), `recommendations.py`.
- **Schemas/routes**: `schemas/registration.py` (`MyRegistration.access`), `schemas/checkin.py`
  (`AttendanceMark.participant_id`, attendee `access`), `routes/checkin.py`, `routes/billing.py`
  (`/dev/stripe/complete` returns `participant_id`).
- **Frontend**: `routes/app.tsx` (Mes inscriptions unified — Annuler only for `access='free'`, "Payé"
  badge), `routes/checkin-manage.tsx` (`participant_id` + access badge), `lib/queries/{checkin,registrations}.ts`.

## Migration

`alembic/versions/3cd4fca81aad_participant_first_attendance_model_adr_.py` — **structural only** (pre-launch,
no data migration): drops `event_registrations` + `event_tickets`, alters `event_participants` (drop
`source`/`source_id`, add the new columns + the two unique constraints) and `event_orders` (add
`holder_name`/`match_opt_in`/`participant_id`). New NOT-NULL columns get a temporary `server_default` so the
ALTER applies to any existing rows, then it's cleared (the model's Python default stays authoritative).
`alembic check` reports no drift.

> If a local DB has stale `event_registrations`/`event_tickets` from before (e.g. the test DB), drop it so
> the schema rebuilds clean — there is no data to preserve.

## Verify

- Backend: `make backend-test` (incl. `tests/stories/test_paid_attendee_journey.py`), `make backend-lint`,
  `alembic check`.
- Manual (stub): create a paid event → buy as a member → **self check-in (QR)** → you appear in
  `GET /occurrences/{id}/participants` and the post-event match prompt can fire. Admin cancels the
  occurrence → the refund list comes from the order. Capacity: 1 free + 1 paid = 2 seats taken.
- Frontend: after "Acheter (test)" the event shows in "Mes inscriptions" with the **Payé** badge.
