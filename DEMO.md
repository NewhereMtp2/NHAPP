# NewHere — Demo data

A one-command, re-runnable seed (`backend/app/db/seed_demo.py`) that creates **login-able
accounts** and **every database state typology** for a live demo: roles, partners + profiles,
free / paid / recurring / first-party / scraped events, registrations, a sold-out date, a past
event with checked-in attendees, reciprocal matches + a pending intent, offers
(discount / gift / affiliate / first-party) with redemptions, promo codes, subscriptions in
every state, notifications, a moderation report, a pending partner invitation, and an
anonymized (RGPD-deleted) tombstone.

**Every account's password is `coucou`.**

## Accès — staging (`staging.newhere.fr`)

La plateforme de démo est en ligne, en HTTPS, **tout en réel** (Stripe *test*, Mistral, embeddings,
géocodage). L'app est **ouverte aux bêta-testeurs** (ADR-090) ; Mailpit reste derrière un **mur basic-auth** :

> **Mur d'accès** — utilisateur : `admin` · mot de passe : `95731f8fb3db3c77efff7841`

| Service | URL | Notes |
|---|---|---|
| **App** (démo) | https://app.staging.newhere.fr | Le point d'entrée, sans mur. Login avec les comptes ci-dessous (`coucou`). |
| **API** | https://api.staging.newhere.fr | Backend FastAPI (`/health` public). |
| **Mails** (Mailpit) | https://mail.staging.newhere.fr | **Tous les emails de la démo arrivent ici** (bienvenue, confirmation d'achat, matching…) — pas d'envoi réel. |
| Auth (GoTrue) | https://auth.staging.newhere.fr | Service d'authentification (usage interne). |
| Stockage (MinIO) | https://s3.staging.newhere.fr | Images / fichiers (usage interne). |

**Parcours de démo conseillé :** ouvrir l'app → se connecter (voir comptes) → pour un test de paiement,
utiliser la carte Stripe test `4242 4242 4242 4242` (date future, CVC quelconque) → la confirmation
et l'email arrivent dans Mailpit.

> Paiements : Stripe est en **mode test** — aucune vraie transaction. Notifications : capturées dans
> **Mailpit** (Brevo/Twilio réels non branchés).

## Run it (local dev)

```bash
# Pristine demo — `make reset` wipes the DB + GoTrue, starts the stack, runs the base seed
# and storage-init; then seed-demo adds the demo accounts + states:
make reset && make seed-demo

# …or additively on a running stack (idempotent — safe to re-run):
make up-full        # Postgres + GoTrue (+ MinIO / Mailpit / Qdrant)
make seed-demo      # depends on migrate

# Then run the app:
cd backend && .venv/bin/uvicorn app.main:app --reload        # API → http://localhost:8000
cd frontend && pnpm dev                                       # SPA → http://localhost:5273
```

GoTrue must be up for password login (the seed creates the accounts there; dev auto-confirms) —
`make reset`/`make up-full` start it. If GoTrue is down the DB still seeds, but those accounts
can't log in until you re-run with it up. Dev emails land in Mailpit → http://localhost:8025.

> `make reset` also runs the **base** dev seed, so three extra fixtures exist —
> `admin@newhere.io`, `user@newhere.io`, `partner@newhere.io` — plus a couple of generic events.
> They're harmless and **not** in GoTrue (no password login); the demo uses the accounts below.

## Accounts (password `coucou`)

### Admin
| Email | Role | What to see |
|---|---|---|
| `admin@newhere.fr` | **super_admin** | The whole back-office (`/admin`): dashboard, members, payments, matching funnel, **moderation** (1 open report), **scraping** review queue (a pending + an approved scraped event), partners, NewHere content (events/offers), promo codes, activity feed. |

### Members (`/app`)
| Email | Subscription | State to demo |
|---|---|---|
| `user1@user.com` (Camille) | **monthly · active** | The "full" member: rich profile (avatar, bio, interests, contacts), **registered** to an upcoming event, **attended** a past event and **rated** it, **1 reciprocal connection** (with user2 — revealed contacts in *Mes connexions*), a **pending match intent** toward user3 (*Rencontres*), **redeemed** an offer 3×, in-app notifications. |
| `user2@user.com` (Léo) | **semiannual · active** | Attended the same past event; **matched with user1** (he sees the connection + contacts too). |
| `user3@user.com` (Yasmine) | monthly · active | **Bought a paid ticket** (Dégustation vin nature — paid order + member-discounted price); attended the past event and is **matchable but not yet reciprocated** (target of user1's pending intent). |
| `user4@user.com` (Tom) | monthly · **cancelling** | Subscription set to **cancel at period end** (access until the period ends; *Mon compte* shows the cancelled state). |
| `user5@user.com` (Nadia) | **none** | **Paywall demo** — no active subscription → the app is gated (402 "Abonnement requis"). |
| `deleted@user.com` | — | **RGPD tombstone** (anonymized, `status='anonymized'`). Cannot log in — demonstrates the deleted-account state with retained accounting link. |

### Partners (`/partner`)
| Email | Partner | State to demo |
|---|---|---|
| `partner1@partner.com` | **Café Riche** | **Full partner profile** (logo, description, address, Instagram). Publishes a **free**, a **paid** (with 20% member discount) and the past event. **2 offers** (a −15% + café-offert local promo, redeemed; a service). **2 coupons**: `CAFE20` (−20% subscription, single-use) + `VIN5` (−5 € on the wine event, 50 uses). A **pending invitation** for a teammate (`recrue@partner.com`). |
| `partner2@partner.com` | **MO.CO** | Lighter profile; **1 published event + 1 draft** (back-office draft state); 1 affiliate offer. |
| `partner3@partner.com` | **Les Halles Castellane** | Minimal partner (just onboarded, no content yet). |

## Content landscape (visible across accounts)

- **Events** — free (`Pique-nique au Peyrou`), paid + member discount (`Dégustation vin nature`),
  **sold-out** (`Atelier peinture (complet)`, capacity 2, filled), **recurring** (`Running hebdomadaire`,
  first-party + featured), **NewHere first-party** (`NewHere Welcome Drinks`), a **draft** (`Expo`),
  and a **past** event (`Soirée jazz`) that powers the matching/connections demo.
- **Publisher pages** — the publisher badge on any event/offer links to the partner page
  (`/app/partners/:id`) or the **NewHere brand** page (`/app/newhere`); member profiles at `/app/users/:id`.
- **Offers** — `local_promotion` (discount + gift), `partner_service`, `affiliate_link`, and a
  first-party NewHere offer (no end date). user1 has used the Café Riche promo 3×.
- **Promo codes** — `CAFE20` (account_signup), `VIN5` + `FETE10` (event_payment on the wine event).
- **Scraped events** — one **pending review** + one **approved** in the admin scraping queue.

## Notes
- **Idempotent**: re-running `make seed-demo` updates the same rows (keyed by email / slug / code) —
  no duplicates. It is **additive** to whatever is already in the DB; use `make reset` first for a
  pristine demo.
- The seed is **dev-only** (creates GoTrue accounts with a known password). Never run it against prod.
