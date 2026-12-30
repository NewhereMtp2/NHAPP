# 07 - UX Flows

## User onboarding

```text
Landing page
  -> Sign up / magic link
  -> Create profile
  -> Pick preferred categories (from taxonomy) + optional free-text interests
  -> Select notification preferences
  -> Optional WhatsApp phone association
  -> Subscription checkout (choose monthly or 6-month; required, immediate, no trial)
  -> Event recommendations
```

App access is gated: without an active subscription the user cannot reach recommendations, registration, notifications or social features.

### Home page sign-up (ADR-112)

```text
Home (photo banner, pitch, 3 benefits, account card)
  -> « S'inscrire » (default): email + password (12 characters, 4 kinds) + 18+ and CGU boxes
       -> email with a link AND a 6-digit code -> code typed -> account created, password saved
       -> /app/onboarding (A1)
     or Continuer avec Google / Recevoir un lien par email (same boxes)
  -> « Se connecter »: email + password, « Mot de passe oublié ? », Google, email link
```

### Free tier (ADR-090, while `free_tier_enabled`)

`/register` and `/join?ref=` lead to the home page. The beta questionnaire is gone (ADR-112); the
A1 onboarding asks for the first name when it is unknown, then its 5 questions.

No paywall: every member is on **Gratuite**. Member prices and discount-only offers are shown as
Premium teasers ("X € en Premium · économisez Y €"); Premium and Coaching are "bientôt disponible"
in the profile's Formules card. Profile: situation (je pense vivre / j'organise mon installation /
je suis récemment arrivé·e), language, and which contact channels connections may see.

### Passwordless sign-in (ADR-092)

```text
Sign-up screen: « J'ai 18 ans ou plus » + CGU/privacy (both required; Google + email buttons stay disabled)
  -> Continuer avec Google  --(redirect)--> /auth/callback
  -> Continuer avec mon email -> one email with a magic link AND a 6-digit code (15 min, single use)
       -> code typed in the app (5 tries, « Renvoyer » after 30 s)  or  link click -> /auth/callback
  -> /auth/sync creates the account (consent parked in localStorage rides along; missing → ask again)
  -> guest purchases with the same email are attached -> A1 onboarding
Login: same email/Google flow; email + password kept (collapsed) for pre-092 accounts.
« Mes événements » › « Je ne trouve pas mon billet »: purchase email -> code -> purchases attached.
```

### Porte B — partner link → guest purchase → activation (ADR-093)

```text
Partner link /public/events/{slug}?ref=CODE  (ref kept for the session)
  -> B-1 co-branded page: partner logo + name, « Réservation via New Here », date, place, price,
     seats left, participants; sold out -> « Prévenez-moi » (waitlist by email)
  -> B-2 first name, email, 18+ + CGV, « J'ai déjà un compte » -> Stripe Checkout
       refused/cancelled -> back on the page, form refilled
  -> B-3 confirmation + « Activez votre espace en 1 clic » (3 benefits; « Plus tard » always there)
       email already an account -> « Votre billet est dans votre espace »
  -> M4 email: ticket recap + « Activer mon espace »
  -> B-4 /activate (email prefilled): link/code or Google, no boxes to re-tick -> Q1 + Q5 -> Mes événements
```

### A1 onboarding (ADR-091)

```text
Sign-up -> A1-3 Bienvenue (first name if missing)
  -> A1-4..A1-8: Q1 arrival month · Q2 situation · Q3 districts (Passer) · Q4 languages · Q5 ≤3 needs
     (one per screen, progress bar, back allowed, saved on each answer, resume on first unanswered)
  -> A1-9 Plan d'installation: 1 event + Services & produits, each with its reason
  -> A1-11 Discover; banner « Il vous reste n questions » until complete
```

## Event discovery

```text
User opens app
  -> Sees recommended events
  -> Filters by category/date/location
  -> Opens event detail
  -> Picks a date (occurrence)
  -> Registers for that occurrence
  -> Chooses visibility to participants
```

Registration, ticket purchase, check-in and matching always target a specific occurrence (date), even for non-recurring events (which have a single occurrence). See ADR-031.

## Event recommendation notification

```text
Recommendation generated
  -> Notification record created
  -> Preferred channel selected
  -> Message sent via WhatsApp/email/push/in-app
  -> User clicks link
  -> Opens event detail in SPA
```

## Event registration and social visibility

```text
Event detail
  -> Register
  -> Toggle: make my registration visible
  -> Toggle: open to contact requests
  -> Confirmation
```

## B3 matching form (ADR-095)

Turning the matching switch on (event page or « Mes événements ») opens « Activer le matching »:
interests, languages, context (amicales / professionnelles / les deux) and, the first time only,
the matching consent box. Turning it off is immediate.

## Post-event matching flow

```text
Event ended (attendance from check-in)
  -> Attendee receives WhatsApp/email prompt (in their locale)
  -> Opens match list = checked-in participants (minus non-matchable / blocked)
  -> Selects people + relationship type (friend / pro / romantic)
  -> If reciprocal -> match created
  -> Both notified by WhatsApp + email; each sees the other's chosen type
```

Anonymous attendees get a post-event email magic link opening a match-only access (scoped, no subscription gate) to the same flow. The link points to the frontend `/match?token=…` landing (`routes/match-landing.tsx`), which calls `GET /match/access` to list co-attendees and `POST /match/access/match-intents` to express a typed intent — the token is the only credential (ADR-024/049).

## Partner onboarding

```text
Admin creates partner invite
  -> Partner receives link
  -> Partner creates account
  -> Partner profile created
  -> Partner can create offers/events
```

## Offer usage flow

```text
User opens offer
  -> Shows offer screen to merchant
  -> Merchant visually validates
  -> User taps 'I used this offer'
  -> Optional rating/comment
```

## Admin scraped event review

```text
n8n scraping job runs
  -> Scraped event appears in admin queue
  -> Admin reviews extracted details
  -> Admin checks duplicates
  -> Admin approves, edits or rejects
  -> Approved event becomes published
```

## Subscription flow

```text
User selects premium
  -> Stripe Checkout
  -> Stripe webhook to FastAPI
  -> subscription status updated
  -> premium features enabled
```

## Event ticket flow

```text
User opens paid event
  -> Clicks buy ticket
  -> Stripe Checkout
  -> Stripe webhook to FastAPI
  -> event_order paid
  -> event_ticket issued
```

## Public iframe event flow (anonymous, corporate site)

```text
Corporate site embeds iframe
  -> Anonymous visitor sees public event
  -> Free event: enters email -> registered
  -> Paid event: enters email -> Stripe Checkout (facial price)
  -> Stripe webhook to FastAPI
  -> event_order paid with user_id null
  -> event_ticket issued with user_id null
```

No member discount applies; no app data is exposed.

## Local dev flow

```text
Developer runs Docker Compose
  -> Frontend localhost
  -> FastAPI localhost
  -> Qdrant localhost
  -> n8n localhost
  -> Cloudflare Tunnel for webhook tests
```

## Deployment flow

```text
Commit code
  -> Deploy to staging with Ansible
  -> Run smoke tests
  -> Validate migrations
  -> Deploy to production with Ansible
```

## Embedding on the corporate site (ADR-077/097)

```html
<iframe src="https://<app-host>/public/events" title="Événements New Here" width="100%" height="900" style="border:0"></iframe>
<iframe src="https://<app-host>/public/offers" title="Services et produits New Here" width="100%" height="900" style="border:0"></iframe>
<script src="https://<app-host>/public/embed.js" async></script>
```
