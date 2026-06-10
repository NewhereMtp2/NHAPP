# NIGHT-REPORT — sprint nuit J1→J5 (mode stub)

> Run autonome suivant `BUILD-RUNBOOK.md`. **J1→J5 terminés, CI locale verte de bout en bout.**
> Backend : 62 tests pytest · ruff · ruff format · mypy · `alembic upgrade head`. Frontend : typecheck · eslint · 3 tests vitest · build SPA. Secret-scan OK.

## Environnement détecté
- git 2.43, Python 3.12.7, uv 0.9.18, Docker 28.1.1 + compose v2.35.1 — OK.
- **Node système = v12.11.1 (trop vieux** pour pnpm ≥16.14 / RR7+Vite ≥20). `nvm` dispo avec v20.19.6.
  - **Résolu sans install globale** : `nvm use 20` (défaut nvm posé sur 20) + pnpm 9.15.9 installé dans le prefix node20. ⚠️ Le profil shell charge node12 → **toute commande frontend doit d'abord `source ~/.nvm/nvm.sh && nvm use 20`** (déjà géré par `scripts/ci.sh`).

## Comment lancer
```
make up          # docker compose : postgres (+ qdrant)
make migrate     # alembic upgrade head
make seed        # python -m app.db.seed (Montpellier + users + events + source + templates)
make backend-test / make backend-lint
make frontend-test    # (nécessite node20 via nvm)
make ci          # = scripts/ci.sh (tout, secret-scan inclus)
# Backend : cd backend && .venv/bin/uvicorn app.main:app --reload
# Front   : make front   (= source nvm + nvm use 20 + pnpm dev en un seul shell, sans parenthèses)
```
Users dev (mot de passe inutile en stub, `POST /dev/login {email}`): `user@`, `admin@` (super_admin), `partner@newhere.io` (partner_admin). Clé interne : `X-Internal-Key: dev-internal-key`.

## ✅ Fait (par jour, commits)

### J1 — Foundation (DoD ✓ : compose up, /health vert, `alembic upgrade head`, build shadcn, CI verte)
- `472a1ac` scaffold monorepo + docker-compose + .env.example + .gitignore
- `2cdd94c` FastAPI app, /health, header versioning, Problem Details, logs structurés
- `7e24b1e` SQLAlchemy base + Alembic + 1ère migration vide
- `cc3abe0` Frontend RR7 (SPA) + Vite + TS + Tailwind + shadcn, tokens CSS, routes role-gated lazy
- `30cb118` CI (GitHub Actions) lint+test back/front + secret-scan ; `scripts/ci.sh`
- `cac4fda` analytics `track()` stub (front+back)

### J2 — Auth / profil / RBAC / tenancy / taxonomie (DoD ✓)
- `da1c5ba` migration identité & tenancy
- `36b7e0d` JWT auth stub + /dev/login + /me + deny-by-default RBAC + `filter_by_city` (inc.8+9 combinés)
- `59cfd27` taxonomie categories + GET /categories
- `67e8c6c` profil CRUD + i18n fr/en/es (front)
- `9ded042` seed dev + Makefile

### J3 — Events / occurrences / capacité / check-in (DoD ✓)
- `e532948` schéma events + récurrence/génération d'occurrences (horizon borné)
- `86eacd1` CRUD event + inscription/annulation + sold-out 409 + check-in QR/manuel + acceptance tests

### J4 — Abonnement (gate) + paiements + iframe public (DoD ✓)
- `b52475a` schéma paiements (subscriptions, orders, tickets, promo)
- `279d54b` gate abonnement (402) + checkout Stripe-stub + `/dev/stripe/complete` + remise abonné + cumul promo + surface `/public/*` + widget iframe

### J5 — Reco + notifications + ingestion (DoD ✓ : onboarding→reco→notif→ingest→review→publié→reco)
- `a9d91d9` schéma notifications/embeddings/participants/translations
- `63a5d23` embeddings stub + worker→Qdrant, reco (retrieval Qdrant city-scoped + rerank stub + explication localisée + cold-start), notifications channel-agnostic (opt-out respecté, localisé), ingestion (contrat normalisé + `/internal/scraped-events` + adapter fixture + review admin approve/reject + dedup + traduction stub)
- Vérifié e2e contre Qdrant réel : 2 events embeddés → reco classe l'event "concert" (0.61) devant "running" (0.0).

## Post-sprint (2026-06-10) — au-delà de J1→J5

Travail après le squelette, vérifié e2e + tests verts (≈86 backend, front OK). Brain à jour
(CLAUDE.md status, 10-backlog "Build status", ADR-039/040/041, 05-data-model, 06 "as-built").

- **Drop Supabase managé → self-hosted (ADR-039)** : GoTrue (`supabase/auth` v2.177.0) + MinIO ; `POST /auth/sync` ; front `@supabase/auth-js`. (`672f715`,`a03a5d0`,`83ae0ee`,`be5b7f3`,`3393254`)
- **Notifications dev (ADR-040)** : transport `dev_email` → **Mailpit**, emails **MJML** (`mrml`), GoTrue SMTP → Mailpit. (`9bcf8f0`)
- **CORS + modes par domaine** (`AUTH_MODE`/`STORAGE_MODE`) + **Vite :5273** + `EXPLORATION.md`. (`c621ee1`,`8c1e85b`)
- **UI minimale** : register/login GoTrue, dashboard user (gate→abo stub→ville→events→reco→inscription, état « inscrit »), admin (review scraping), `make dev-admin`. (`1c7854e`,`2e390da`)
- **Espace partenaire** : `/partner` (créer/publier ses events) + `make dev-partner`. (`a867abd`)
- **Onboarding partenaire (ADR-041)** : créer partenaire + **lien d'invitation** (email MJML/Mailpit) ; le lien = **page d'inscription** qui attribue le rôle ; admin voit membres + invitations en attente. (`f2f0d1c`,`599e5ba`,`5d2f295`)
- **Env par service** : `backend/.env` + `frontend/.env` (plus de `.env` racine). (`264ce3d`)
- **Check-in (ADR-023)** : QR par occurrence + présence manuelle (owner/admin), sélecteur de date (récurrents), badge QR/manuel. (`f7be979`,`4508d26`,`e1a36d9`)
- **Fix tenancy partenaire** : ville d'un event partenaire gouvernée par le partenaire (pas la ville du compte) ; ville d'accueil par défaut = ville du partenaire à l'acceptation. (`f207907`,`6a112f3`)

## Run de nuit autonome (2026-06-10, soir → nuit) — M7 + §4 + M8

Run `/loop` autonome (mode stub, aucun appel externe réel, pas de `git push`). Chaque incrément :
1 feature = 1 story `@pytest.mark.story`, codes d'erreur typés (`app/core/errors.py` +
`frontend/src/lib/errors.ts`), logs structurés aux mutations, données front via hooks TanStack
Query, migrations Alembic autogenerate, `make ci` vert à chaque commit, brain synchronisé. ADRs
**046 → 047**. 14 commits. Stories backend : 25 (toutes vertes) ; front : 10 tests vitest.

- **M7 — Offres partenaires (complet)** :
  - M7.1+2 **Modèle + CRUD partenaire** (`offers`/`offer_redemptions`/`offer_broadcasts`, migration ; `POST`/`PATCH /offers`, `GET /offers/{id}`, `GET /partner/offers`) — **ADR-046**, ownership réutilisant le pattern events. (`d33b8ee`)
  - M7.3 **Listing membre** `GET /offers` (city-scopé, publié, fenêtre active) + section `/app` via hook. (`f828252`)
  - M7.4 **Redemption** `POST /offers/{id}/redeem` (idempotent `UNIQUE(offer,user)`, note 1-5 ADR-027, `redemption_count`, log `offer_redeemed`) + UI Marquer utilisée. (`f448111`)
  - M7.5 **UI partenaire** (créer/publier/archiver + compteur d'usages) via hooks Query. (`241a391`)
  - M7.6 **Broadcast back-office (ADR-026)** `POST /admin/offers/{id}/broadcast` : audience all/manual/filtered (ville/catégories/langue), email free-text traduit par destinataire (LLM stub), WhatsApp template, 1 notif localisée/destinataire via la couche notifications (dev_email→Mailpit), audit `offer_broadcasts`. (`c70b6f8`)
- **§4.1 — Mes inscriptions + désinscription** : section `/app` + `useCancelRegistration` (annule via `cancel-registration`, erreur typée au double-annulation). (`2e39727`)
- **§4.2 — Migration TanStack Query de TOUTES les surfaces** (ADR-044) : partner-accept (`e3af5f1`), checkin-scan + public-event (`f5c8b37`), partner complet (`5dc34a6`), admin complet (`2984692`). Restent en `apiFetch` brut uniquement les commandes non-cacheables / loaders RR.
- **M8 — Matching post-event (partiel, ADR-047 + ADR-024)** :
  - M8.1 **`event_participants` peuplé au check-in** (QR + manuel) via `matching.sync_participant_on_attendance`, `is_matchable` = opt-in ; `register` accepte `match_opt_in` ; `GET /occurrences/{id}/participants` (matchables, gardé `not_a_participant` 403). (`f142ae0`)
  - M8.2 **Intents typés + réciprocité + notif localisée** : tables `match_intents`/`matches` (migration), `POST /occurrences/{id}/match-intents`, paire canonique a<b, notif email aux deux comptes. (`5462794`)
  - M8.3 **UI rencontres** : panneau « Rencontres » sous les inscriptions où l'on était présent (liste + intent Ami/Pro/Romantique, état Demande envoyée / Connecté). (`4db8b40`)
  - M8.4 **Liste des connexions** : `GET /matches` (nom de l'autre, événement/date, type de chaque côté) + section « Mes connexions » dans `/app`. (`49ecfe6`)

**Reste M8** : magic-link anonyme + participants au check-in anonyme (ticket), canal WhatsApp pour la notif de match, note d'événement (`event_participants.event_rating`, ADR-027), block/report + modération admin. **Hors M8** : UI d'upload d'images (presign existe).

## Décisions de réconciliation (runbook ↔ invariants brain — le brain l'emporte, cf CLAUDE.md)
- **URLs non versionnées** : le runbook écrit `/v1/...` en raccourci ; ADR-034 impose URLs non versionnées + version par header `X-API-Version` (défaut 1, renvoyé en écho). Implémenté ainsi (`/health`, `/me`, `/dev/login`, …).
- **Gate = dépendance, pas middleware** : `require_subscription` attaché aux routers applicatifs (exempts : auth, billing, account/health, `/public/*`, internal, admin-review) ; staff/partner bypass. Équivalent fonctionnel au middleware, mais testable avec l'override de session DB. Une nouvelle route applicative doit être ajoutée à un router gated (pas gated par défaut au niveau ASGI).
- **Commits directs sur `master`** (repo solo, aucun remote ; pas de `git push`, conforme runbook).
- **shadcn sans CLI interactive** : `button` + `cn()` + tokens CSS écrits à la main selon conventions shadcn ; `components.json` prêt pour ajouts via CLI.
- **`pnpm overrides: vite 6.4.3`** pour dédupliquer les types Vite (conflit plugin RR7/tsconfig-paths).
- **Emails dev en `@newhere.io`** (et non `.local`, rejeté par email-validator car domaine special-use).
- **partners créés dès J2**, **sources/scraped_events/images dès J3** (schéma complet d'emblée pour éviter des migrations redondantes).

## 🔌 À brancher par l'humain (passer les stubs en réel)
Chaque provider est derrière un port avec une impl `stub` active et une impl `real` en `TODO(real)` non câblée :
- **~~Supabase Auth~~ → fait : self-hosted GoTrue** (ADR-039). `app/providers/auth.py::GoTrueAuthProvider` (HS256). Conteneur `auth` dans docker-compose ; `POST /auth/sync` provisionne `public.users`. Reste à faire pour la prod : SMTP réel (Brevo) pour confirmation/magic-link, secret `GOTRUE_JWT_SECRET` fort, OAuth/OTP si besoin.
- **~~Supabase Storage~~ → fait : MinIO** (ADR-039). `app/providers/storage.py::MinioStorageProvider` + `POST /uploads/presign`. Reste : bucket prod + (option) bascule S3/R2.
- **Notifications dev → email + Mailpit + MJML** (ADR-040, fait). `NOTIFICATION_TRANSPORT=dev_email` envoie tout canal (WhatsApp/push inclus) en email vers Mailpit (UI http://localhost:8025) ; emails générés en MJML (`mrml`) depuis `backend/app/templates/email/*.mjml`. GoTrue (magic-link/recovery) routé vers Mailpit aussi. Pour la prod : passer `notification_transport=real` (Brevo/Twilio) — `BrevoTwilioProvider` reste `TODO(real)`.
- **Stripe** : `app/providers/payments.py::StripePaymentProvider` (Checkout réel) + `POST /webhooks/stripe` (vérif signature, idempotence via `payment_events`/`subscription_events`). Produits plan mensuel / 6-mois ; `STRIPE_*`. `/dev/stripe/complete` = stub-only.
- **Brevo / Twilio** : `app/providers/notifications.py::BrevoTwilioProvider` (email Brevo ; WhatsApp Twilio **template approuvé** ADR-020). `BREVO_API_KEY`, sender vérifié, SPF/DKIM/DMARC. Lead-time Meta/WhatsApp à lancer.
- **BGE-M3 / BGE-reranker** : `app/providers/embeddings.py::BGEEmbeddingProvider` (dim 1024) + rerank réel dans `services/recommendations.py` (actuellement identité).
- **Mistral Small** : `app/providers/llm.py::MistralProvider` (traduction `content_translations`, structuration scraping, explication reco).
- **Scraper réel** : `app/providers/scraper.py` — remplacer `FixtureScraperAdapter` par Crawl4AI/Playwright + structuration LLM (adapters `ics`/`api`/`manual` se branchent pareil).
- **Secrets** : passer `.env` → Ansible Vault (staging/prod) ; régénérer `JWT_SECRET` (≥32 octets) et `INTERNAL_API_KEY`.
- **Qdrant prod** : URL gérée + recréation du collection `events` via le worker (POST `/internal/embeddings/run`).
- **Sentry** : DSN client (front) + hook serveur (placeholder dans config).

## 🔍 À vérifier
- Lancer Qdrant avant l'embedding/reco en local : `docker compose -f infra/docker-compose.yml up -d qdrant` (les tests utilisent un Qdrant in-memory, donc pas requis pour `pytest`).
- CI GitHub Actions (`.github/workflows/ci.yml`) non exécutée ici (pas de remote) — relire avant le premier push (services postgres, pnpm/action-setup, gitleaks).
- Capacité : oversell possible sous checkouts simultanés (accepté MVP, ADR-018).
- ~~`event_participants` non peuplée~~ → **fait (M8.1)** : peuplé au check-in (QR + manuel) ; opt-in matching via `match_opt_in`.

## ⏭️ Suite (hors sprint, ordre suggéré)
- **Matching post-event (M8) — reste** : magic-link anonyme (`match_access_tokens`, bypass gate), peuplement participant au check-in **anonyme** (ticket), canal WhatsApp pour la notif de match (template approuvé), `GET /matches`, note d'événement (`event_participants.event_rating`, ADR-027), block/report + file de modération admin. (Fait : participants au check-in compte, liste, intents typés, réciprocité+notif email, UI membre.)
- **Upload d'images (UI)** : endpoint presign existe (`POST /uploads/presign`) ; reste l'UI d'attache d'images events/offres (table `images` prête).
- **WhatsApp/Twilio (M5)** + templates approuvés.
- **Ingestion multi-sources réelle (M3)** : adapters réels, dedup par embedding (ADR-029, pré-filtre ville+date → similarité), `/admin/sources` CRUD.
- ~~**Offres & broadcast (M7)**~~ → **fait** (ADR-046 + ADR-026, voir run de nuit).
- **Compte/RGPD** : `/account/export`, `/account/delete` (anonymisation immédiate, ADR-015), `consent_records`.
- **Admin** : `/admin/promo-codes`, `/admin/partners/{id}/invite`, `/admin/health/dependencies`, annulation d'occurrence + liste de remboursement.
- **Front** : câbler l'auth réelle (session Supabase → rôles), écrans reco/notifications/onboarding, surfaces partner/admin.
- **Observabilité/analytics Mixpanel (M9)**, **backups + staging/prod Ansible (M10/11)**.

## ⛔ Bloqué
Aucun blocage. Aucune opération externe/irréversible tentée (pas d'appel réseau réel, pas de compte créé, pas de `git push`, pas de suppression de données).
