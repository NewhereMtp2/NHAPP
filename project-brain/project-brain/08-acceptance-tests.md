# 08 - Acceptance Tests

## Authentication

- A user can sign up with email.
- A user can log in.
- After login the visitor lands on the surface their role owns: an admin bounced to `/login?next=/app` (RoleGate, e.g. from a bookmark or the home "enter" button) still lands on `/admin`, not on the member app — `?next` is honoured only for a real destination, never a bare surface root, and never a surface the role cannot use.
- FastAPI rejects unauthenticated requests to protected endpoints.
- FastAPI returns current user from /me.

## RBAC

- A normal user cannot access admin endpoints.
- A partner member cannot edit another partner's resources.
- An admin can review scraped events.
- An ingestion source runs end-to-end (adapter fetch → LLM categorization → dedup) into the admin review queue (ADR-036/052).
- A super admin can manage organizations.
- An admin sees paginated (offset+total), first-party-only events and offers lists in the back-office (separate screens); partner items are excluded (ADR-064).
- An admin can add/remove an event's occurrences via edit; removing a date with registered participants is rejected (409), and an event must keep at least one date (ADR-031).
- The admin event list excludes archived events from every provenance tab; they are reachable only through the dedicated "Archivés" tab (`status=archived`).
- A NewHere admin can edit a partner's public page (logo, description, links, languages) without the partner logging in; the form is shared with the partner's own profile screen.

## Frontend/API boundary

- Business writes go through FastAPI.
- Frontend does not directly write to business tables (FastAPI is the only DB client, ADR-003/039).

## Access gate (subscription)

- An account without an active subscription gets 402/403 on app endpoints (ADR-016).
- Auth, billing/checkout, account, health and `/public/*` are reachable without a subscription.
- A user can subscribe to the monthly plan or the 6-month plan; there is no free trial.

## Tenancy

- Every city-scoped list/read filters by `city_id`; data from another city is never returned (ADR-013).
- A city-scoped admin only sees their granted city's back-office data (ADR-014).

## Profile

- User can update free-text interests.
- User can pick preferred categories from the taxonomy; a slug outside the taxonomy is rejected (ADR-019).
- User can set spoken languages (ADR-030) and display language `locale` (ADR-022).
- User can update notification preferences.
- Updating profile can enqueue embedding refresh.

## Internationalization

- The UI is available in fr/en/es; a user's `locale` drives UI, content display and push language (ADR-022).
- Partner content is auto-translated on publish; a missing/stale translation falls back to `source_locale`.
- An approved scraped event is translated into fr/en/es on admin approval.
- A push (email/WhatsApp) is rendered in the recipient's locale.

## Events and occurrences

- Admin can create an event; partner can create an event for own organization.
- A non-recurring event has exactly one occurrence; a recurring event (weekly/monthly) generates occurrences over the horizon (ADR-031).
- The extension job adds future occurrences as the horizon rolls forward.
- User can list published events and view event detail with upcoming occurrences.
- User can register for a specific occurrence and cancel that registration.
- Registering twice for the same occurrence is rejected (idempotent): unique by account, and by email for anonymous.
- Editing the event definition updates all occurrences (and regenerates translations).
- One occurrence can be cancelled without ending the series; cancellation yields the paid-attendee refund list, logged in `admin_audit_logs`.
- Any archive or occurrence-cancel that produces refunds emails NewHere admins a named recap: attendee, amount, and a deep link to the Stripe payment (or an explicit "look it up manually" when there is no payment intent). It fires whoever archived — admin or partner (ADR-076).
- The ticket confirmation email is self-contained proof: holder, event, date, venue, amount and the entry code, with no link to a non-existent ticket screen (ADR-076).
- One or more categories per event, exactly one primary (ADR-019).
- An occurrence can carry an end time as well as a start; a recurring event reuses the anchor's duration. An end before its start is rejected in the form.
- The event form offers "Enregistrer" (keeps the selected status) and, on staff surfaces, "Publier" (forces `published`); a partner is still clamped to `pending_review` server-side (ADR-072).
- A paid event's subscriber discount is visible while browsing, not only on the detail: `EventSummary` carries `member_discount_pct`, and the card shows the struck facial price next to the member price.
- The member catalog lists only events with a scheduled occurrence still ahead, soonest first; a featured event still hoists, but publisher identity no longer reorders the list (ADR-078). `include_past=true` opts back into the full catalog.
- A staff account browsing the member surface sees exactly what a member sees: no draft, no expired offer, no offer awaiting review. Editorial views are requested by name (`?status=`), never granted by role (ADR-078).
- An accented title yields a readable slug (`…-saint-guilhem-le-desert`), and a link shared under the previous slug still resolves — on the member detail and on the public event page (ADR-078).

## Capacity and check-in

- Registration/checkout is refused with 409 `event_sold_out` when `seats_taken >= occurrence.capacity`; unlimited when capacity is null (ADR-018).
- Capacity counts confirmed registrations (free) and valid tickets (paid), accounts and anonymous in one pool, per occurrence.
- An account holder can self-check-in by scanning the occurrence QR (sets `attended`, method `qr`).
- An event admin can mark attendance manually, including for anonymous ticket holders (method `manual`) (ADR-023).

## Scraping review

- An adapter submits candidates in the normalized contract, tagged with `source_id`; a malformed payload is rejected (ADR-036).
- A source can be enabled/disabled and reconfigured from the back-office without redeploy.
- The downstream pipeline (structuring/dedup/translation/review) behaves identically regardless of source type.
- Scraped event appears in admin queue.
- Scraped event is not public before approval.
- Admin can approve scraped event.
- Admin can reject scraped event.
- A likely duplicate (city + date pre-filter, then embedding similarity) is flagged `duplicate_suggested` with `duplicate_of_event_id` and `similarity_score` (ADR-029).
- A discarded duplicate is not hard-deleted: the row is kept as `discarded_duplicate` and the discard is logged (job_logs / admin_audit_logs).

## Qdrant indexing

- Published event can be embedded and upserted to Qdrant.
- Updating event creates or updates embedding job.
- Qdrant point contains source reference.
- Deleting/unpublishing event removes or disables vector search result.
- Application can rebuild Qdrant from PostgreSQL.
- Publishing an event indexes it into Qdrant synchronously — created-as-published, admin-approved, or an edit of a published event — so it is discoverable immediately, without waiting for the batch worker (ADR-074).

## Recommendations

- User can request recommended events.
- Recommendation results only include published events that still have a date ahead — on the embedding path, the cold-start popular path, and after re-checking Qdrant hits against Postgres (ADR-078).
- Recommendation response includes score and optional explanation.
- Each recommendation carries the full event summary, so Discover renders it without cross-referencing the paginated catalog list (ADR-074).
- The member catalog (`GET /events`) supports `offset` paging so the finder can reach events beyond the first page (ADR-074).

- An account already carrying a live subscription cannot open a second checkout (`subscription_already_active`, 409); changing your mind after cancelling is `POST /account/resume-subscription`, not a new purchase (ADR-081).
- The back-office shows the *effective* subscription state — `expired` when the period is over, `cancelling` when scheduled to end — never "active" next to a past date; the dashboard counts only subscriptions inside their period.
- `POST /internal/subscriptions/lapse` closes out expired subscriptions, idempotently, backdating `canceled_at` to the period end.

## Notifications

- Notification is created independently of delivery channel.
- User with WhatsApp disabled does not receive WhatsApp notification.
- User with email enabled can receive email notification.
- Failed notification records error status.
- Delivery attempt is logged.

## WhatsApp

- WhatsApp webhook validates request signature or shared secret.
- Incoming webhook is logged.
- Outgoing notification status is stored.

## Payments

- User can create subscription checkout session (monthly or 6-month plan).
- Stripe subscription webhook updates subscription table.
- A member can cancel their subscription at period end: access continues until `current_period_end`, then the app re-gates (402); no refund. Re-cancelling is idempotent; cancelling without an active subscription returns `no_active_subscription` (409). The `customer.subscription.deleted` webhook marks the subscription `canceled` when the period closes (ADR-059).
- Event ticket payment creates event_order tied to an occurrence.
- Stripe event payment webhook issues ticket.
- On a completed paid order, a confirmation email is sent to the buyer — a member via the
  notification layer (localized, opt-in aware), an anonymous buyer via a direct FR email (ADR-066).
- Subscription and event ticket payments are stored separately.
- A subscriber pays the discounted price when `member_discount_pct` is set; an anonymous buyer always pays the facial price (no member discount) (ADR-016/017).
- A valid `account_signup` promo applies its Stripe coupon at subscription checkout and records a redemption; an `event_payment` promo applies at event checkout, anonymous included (`user_id = null`) (ADR-025).
- A subscriber's `event_payment` promo stacks on top of the member discount; an anonymous buyer gets the promo off the facial price (no member discount).
- A promo past its validity or `max_uses` is refused.
- An admin can refund a single ticket order: the provider is called, the order carries the refund reference and `refunded_at`, the admission is cancelled and the seat freed. Refunding twice is a no-op; a partner is refused (403); a provider error leaves the order `paid` and returns `refund_failed` (ADR-088).
- An admin can ventilate ticket revenue by category, by partner and by month over a date window; a refund reduces `net_cents` without touching `gross_cents`, an event with no partner is reported under `newhere`, and each event counts once (primary category only) (ADR-087).
- An event or a Service & Produit can be duplicated: content, categories, dates and images are copied, the copy is a `draft` with a fresh slug and no featured flag / review verdict / check-in code, and the original is untouched (ADR-086).
- An event with an open early-bird window sells at `presale_price_cents`; once `presale_until` has passed, or if the presale is not actually cheaper, the standard `price_cents` applies. `effective_price_cents` on the summary/detail is what a buyer pays now; `price_cents` stays the standard price so the UI can strike it through (ADR-085).
- A promo code can be entered at ticket checkout and at subscription checkout from the app — not only through the API (ADR-085).
- A ticket for an event of a partner whose Stripe account can take payments is paid out to the partner (destination charge), NewHere keeping its commission (partner rate × HT amount) plus the estimated Stripe fee when the partner bears the fees; a refund reverses the partner's transfer and returns NewHere's fee. First-party events and partners not yet active stay on NewHere's account (ADR-106, `test_partner_sales_payout_journey`).
- When a partner sale is refunded, the buyer always gets the full amount back. If the partner caused it (the partner archived its event, or an admin ticked « À la demande du partenaire » when cancelling a date or refunding an order), NewHere keeps its commission and payment fee and the partner bears them; otherwise NewHere gives its fee back (ADR-107, `test_partner_sales_payout_journey`).
- A partner's paid, unrefunded sales are paid out to its bank by the daily job once the date has been over for 7 days, net of NewHere's fee, in one payout per partner, never twice; dates too recent and refunded sales are not paid; a partner whose funds aren't available yet is retried the next day, and a payout the bank rejects is paid again by the next run. The partner sees its payouts and their status on its Payments page (ADR-108, `test_partner_payouts_journey`).
- On the 1st of each month each partner gets one Stripe invoice from NewHere for the fees kept on its previous month's sales — commission and flat payment fee as HT lines, + 20 % VAT, already settled — with its legal name, address, SIREN and VAT number; a partner with incomplete billing details is skipped (and sees what is missing on its Payments page) until completed; nothing is invoiced twice; a sale refunded after being invoiced, with NewHere's fee given back, gets a credit note. The partner lists its invoices with the Stripe PDF (ADR-109, `test_commission_invoices_journey`).
- When the partner bears the Stripe fees, it pays exactly the actual Stripe fee of each sale (+ NewHere's VAT on it): NewHere holds a cap at payment time (3.25 % + 0.25 €) and gives the partner back the difference as soon as Stripe reports the fee, once (ADR-110, `test_partner_sales_payout_journey`).

## Public / anonymous (iframe)

- `/public/*` is reachable without auth and never exposes app/user data (ADR-017).
- An anonymous visitor can register to a free occurrence (name + email, `user_id = null`) and appears in the match list.
- An anonymous visitor can buy a ticket (name + email on `event_orders`, `user_id = null`); on payment a paid `event_participants` row is created (ADR-024).
- Anonymous public checkout is refused when the occurrence is sold out.
- `GET /public/events` lists the active city's published, *upcoming* events (offset-paginated with a total), filterable by category / free-or-paid / keyword; a draft is never returned (ADR-077).
- `GET /public/offers` lists the active city's published, in-window offers the same way, filterable by type / keyword.
- Public cards carry the facial price and the member discount, so a non-member sees what a membership would save (ADR-075).
- `GET /public/categories` serves the filter vocabulary without a session.
- An oversized page (`limit > 50`) is refused rather than served — the embed browses, it does not export.
- On staging, `/public` and `/assets` bypass the basicAuth wall, otherwise the iframe cannot prompt and renders empty (ADR-077).

## Beta (ADR-090)

- With the free tier on, a signed-in member with no subscription reaches every app endpoint (no 402) and `GET /account/subscription` reports `tier: free`.
- A free member sees an event's `member_price_cents` but is charged the facial price; a Premium member is charged the member price.
- A free member can redeem a welcome-gift offer; redeeming a discount-only offer returns 402 `premium_required`; a Premium member can redeem it.
- (No longer asked since ADR-112; API kept for past answers.) The beta questionnaire is stored after sign-up, seeds the profile's arrival situation, is listed to admins, exported with the account and erased on deletion.
- A member sets `arrival_situation` and `shared_contact_channels`; unknown values are 422; a match only reveals shared, filled channels.
- `GET /recommendations/offers` ranks offers by the member's interests; with no signal, featured offers come first.

## Offers

- Partner can create offer.
- User can view active offer.
- User can mark offer as used.
- Offer redemption is recorded; an optional 1-5 rating can be attached (ADR-027).
- A NewHere admin can broadcast an offer to an audience (all / subset / filtered); email sends translated free text, WhatsApp uses an approved template; one localized notification per recipient, audited in `offer_broadcasts` (ADR-026).
- An offer carries a facial price (`price_cents`, what a non-member pays) alongside the member `discount_pct`, on both the summary and the detail, so the struck-price/member-price pair renders wherever the offer appears — including outside the app (ADR-075).
- The facial price can be cleared explicitly (`clear_price_cents`), like the end date.
- Only NewHere can create an `affiliate_link` offer or set an `affiliate_url`: a partner is refused (403) whichever type it tries, and a URL on a non-affiliate type is refused (422) even for an admin (ADR-075).
- A member sees an affiliate offer as an outbound link ("Y aller"), not as a redeem-in-store action.
- Display vocabulary is "Service & Produit" in fr/en/es; the table, API fields and routes keep `offer` (ADR-075).
- A partner can issue an `offer_redemption` coupon scoped to one of their own services/products, capped by `max_uses`; a member consumes it by entering the code when redeeming. An exhausted or mismatched code fails the redeem (`promo_exhausted` / `promo_invalid`), while the offer itself stays redeemable without a code. No Stripe coupon is mirrored — the benefit is granted in the partner's shop (ADR-085).

## Authentication & guest purchases (ADR-092)

- No account is created without « J'ai 18 ans ou plus » and CGU/privacy accepted (`adult_confirmation_required`); an existing account is never blocked.
- Creating an account with the email used for a guest purchase attaches that purchase automatically.
- « Je ne trouve pas mon billet » attaches purchases made with another email after a 6-digit code sent there; resend after 30 s; 5 wrong codes require a new code; a code is single use and valid 15 minutes.

## Home page (ADR-112)

- The home page shows the sign-up form first and does not mention the Beta.
- A new password needs 12 characters with upper case, lower case, digit and special character; the form names what is missing, and GoTrue refuses it too.
- Signing up with a password saves it only after the emailed code (or link) has proved the address.
- Nothing is sent while the 18+ and CGU boxes are not both ticked.
- `/register` and `/join?ref=` open the same form, keeping the partner code; no questionnaire is asked.
- A new member whose first name is unknown is asked for it on the onboarding welcome.

## Porte B — guest purchase from a partner (ADR-093)

- A guest cannot buy or register without « 18 ans ou plus » and the CGV ticked.
- The partner code of the link is stored on the purchase, then on the account when it is activated; the first partner is kept.
- Activating the account with the purchase email needs no second consent; the ticket appears in the account.
- A guest purchase made with an account's email lands on that account.
- The public page shows the partner and the participant count; a sold-out occurrence offers a waiting list (one entry per email).

## Accounts-only matching and M6 unsubscribe (ADR-096)

- A guest never appears in a match list; after the event they are invited to activate, then appear.
- A guest cannot opt into matching at purchase without the distinct matching consent.
- Every M6 has an unsubscribe link; once used, M6 stops for that email; a forged link is refused.

## B3 matching (ADR-095)

- Turning matching on shows interests, languages and context, prefilled with what is known.
- Without the explicit matching consent, matching stays off; once given, it is not asked again.
- Languages given at B3 count as Q4 of the arrival referential; A1 does not ask them again.

## Arrival-journey reminders (ADR-094)

- A guest without an account gets « C'est demain : retrouvez votre billet » once, within 36 h of the event.
- A member who has not finished A1 gets the J+1 reminder once; a finished onboarding gets none.
- When a seat frees up on a full occurrence, the waiting list is told (as many as free seats).
- From 6 participants, participants without matching are invited to turn it on at J-3; below 6, nothing.
- Nobody gets more than one of these messages per 24 h.

## Onboarding A1 & arrival referential (ADR-091)

- A new member answers 5 questions, one per screen; each answer is saved immediately and the member resumes on the first unanswered question.
- Only Q3 (districts) can be skipped; Q5 accepts at most 3 needs; Q1 accepts a month 24 months back to 12 ahead; Q3 accepts only known districts/communes, « Je ne sais pas encore » being exclusive.
- An answer given at any door (A1, B1 activation, B3 matching) is never asked again; the progress is recomputed.
- Arrival status (not arrived / < 3 months / > 3 months) is computed from Q1, never asked.
- Every answer stays editable from the profile.

## Post-event matching and moderation

- After an occurrence, the match list shows only checked-in participants, excluding non-matchable and blocked users (ADR-023/024).
- A user can express a typed intent (friend/pro/romantic) toward a participant.
- A reciprocal pair (regardless of type) creates a match and notifies both by WhatsApp + email in each one's locale.
- A revealed contact offers copy (with a confirmation toast) and open: an https:// universal link per channel (wa.me, t.me, instagram.com, tel:, mailto:) so the native app opens when installed and the web version otherwise. An unusable value renders no open button rather than a broken link.
- An anonymous attendee appears in matching only if they opted in (`match_opt_in`) at registration/checkout; otherwise they are never listed.
- An anonymous attendee (opted in) can join matching via a post-event match-only magic link (scoped, no subscription gate).
- A checked-in participant can optionally rate the occurrence 1-5, accounts and anonymous alike (ADR-027).
- User can hide their attendance / set themselves non-matchable.
- User can block another user; a blocked user never appears in a match list — including the blocker's own "Rencontres" list (ADR-079).
- User can block or report another user straight from "Rencontres" (`POST /matches/block|report`), not only from the participant list of the event where they met.
- User can report another user.
- An admin closes a report with an explicit outcome — `dismiss` | `warn` | `suspend` — recorded with the moderator and a note; re-resolving is a 409 (ADR-079).
- `warn` and `suspend` email the moderated member in their locale; a suspended account is refused with `account_suspended` (401) and can be reinstated from the member sheet.
- The moderation queue carries both parties by id and name, the reported account's status, and how many reports that account already has.
- Every outgoing email ends with the company's legal notice, injected from settings and localized fr/en/es (ADR-079).

## Privacy / GDPR

- `GET /account/export` returns the user's own data (profile, registrations, consents, preferences) and no other user's data.
- `POST /account/delete` anonymizes immediately: PII scrubbed, profile vector removed from Qdrant, pending notifications cancelled, match intents/matches and blocks dropped; `status = 'anonymized'` (ADR-015).
- Payment/accounting records (orders, tickets, subscription/payment events) are retained with an anonymized link after deletion.
- Consent changes are appended to `consent_records`; current opt-in state stays on `notification_preferences`.
- WhatsApp opt-in is explicit and recorded; opting out (STOP or toggle) records a withdrawal.

## Observability

- API errors are logged.
- Payment webhooks are logged.
- Notification attempts are logged.
- Scraping jobs are logged.
- Embedding jobs are logged.

## Backups

- Daily PostgreSQL backup exists.
- Daily storage backup/export exists or storage backup strategy is documented.
- Daily Qdrant snapshot exists.
- Daily n8n backup exists.
- Restore to staging has been tested.

## Client batch 2026-12-14 (ADR-101)

- Choosing « Autre » in Q2 or Q5 requires a precision, kept until « Autre » is unticked; Q2 offers « Retraité ».
- An event accepts free keywords (normalized, ≤10) and the `walks` / `hikes` categories.
- An admin removes a partner: its untouched content is deleted, the rest archived, its team loses access, and it disappears from every list.
- Every registration emails the participant a QR code + unique code, exact time and place, important information, conditions and the organiser's contact, and emails the organiser.
- The organiser receives the list of registered people once, within the 24 h before the occurrence.

## Offer wizard (ADR-102)

- The first step asks what to offer; the details step shows only the fields of that kind.
- A draft is saved server-side and resumes on another device.
- Nothing is published without the attestation; a partner's offer goes to review, an admin's is published.
- A course with N sessions becomes an event with N weekly occurrences.
- The open named tariff (cheapest in its window) is the price a buyer pays.
- A service or product can carry an indicative price range.

## Legal versions, partner documents, exports (ADR-103)

- A new CGU version flagged for re-acceptance blocks existing members until they accept it; the accepted version is recorded.
- A partner uploads PDF documents; an event's own CGV replace the partner's standard CGV on that event.
- Admins export any dataset of their cities as CSV or PDF; partners only their own; every export is audit-logged.

## Scheduled jobs

- Every `/internal/*` job ships with a systemd timer generated from the `newhere_jobs` list — notifications every 15 min, match prompts hourly, ingestion/embeddings/lapse daily, digest and horizon weekly (ADR-082).
- Each job is idempotent, so a replayed or doubled tick changes nothing.

## Deployment

- Staging deploy works via Ansible.
- Production deploy works via Ansible.
- Production deploy is not performed directly from local without staging validation.

## Admin « Partenaires » lot 1 (ADR-111)

Story tests: `backend/tests/stories/test_admin_partners_journey.py`.

- [x] Every existing partner has a code, and two partners never share one (format `MARINA27`, unique in base, generated at insert, migration for existing partners).
- [x] No partner with history can be deleted, even by a direct API call (409 `partner_has_history`).
- [x] Suspending a partner leaves sold tickets valid: no cancellation, no refund, check-in still works; content hidden and no new sale.
- [x] Archiving cancels no date and ends the team's portal access.
- [x] Invitations can be reminded (one, or all unanswered for 7 days) and cancelled; they are kept.
- [x] Every partner action is in its history with its named author and before / after values.
- [x] An admin without a verified second factor (aal1) has no admin rights.

