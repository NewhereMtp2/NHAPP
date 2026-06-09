# BUILD RUNBOOK — sprint nuit J1→J5 (exécution autonome)

But : exécuter J1→J5 de `implementation-plan-5d.md` **sans supervision**, de façon déterministe (tout en mode stub, hors-ligne).
Suivre les invariants du `CLAUDE.md` et le data model `project-brain/project-brain/05-data-model.md`.
En cas d'ambiguïté ou d'opération irréversible/externe : **s'arrêter et écrire dans `NIGHT-REPORT.md`**, ne pas deviner.

## Prérequis machine (si un manque → NOTER dans NIGHT-REPORT, ne pas installer en global)
- Docker + docker compose, Python ≥ 3.12 + `uv`, Node ≥ 20 + `pnpm`, `git`.

## Stack (pins ; si une version casse, prendre la dernière stable et le noter)
- **Backend** : FastAPI, SQLAlchemy 2.0 (mapped dataclasses/typed), Alembic, Pydantic v2, `uv` pour la gestion des deps, `pytest` + `httpx` + `pytest-asyncio`, `ruff` (lint+format), `mypy`.
- **Frontend** : React Router v7 (framework mode, SPA), Vite, TypeScript, Tailwind, shadcn/ui (CLI), `vitest` + Testing Library, `eslint`.
- **Infra locale** : Postgres 16, Qdrant (image officielle, pas requis avant J5), Traefik (optionnel local).

## Layout du repo
```
backend/    app/(api, core, db, models, schemas, services, providers, workers) ; alembic/ ; tests/ ; pyproject.toml
frontend/   src/(routes, components/ui, lib, providers, i18n) ; index.html ; package.json
infra/      docker-compose.yml ; (ansible/ skeleton)
.env.example
```

## Intégrations = mode STUB (rien d'externe cette nuit)
Switch par variable d'env **`INTEGRATIONS_MODE=stub`** (défaut). Chaque provider est derrière une interface (port) ; on fournit une impl `stub` et on laisse l'impl `real` en TODO non câblé.

- **Auth (Supabase Auth en prod)** → en stub : un `AuthProvider` local.
  - Endpoint **`POST /v1/dev/login`** (activé seulement si `INTEGRATIONS_MODE=stub`) qui émet un **JWT signé localement** (secret `JWT_SECRET` du `.env`) pour un user seedé.
  - Le middleware valide ce JWT (mêmes claims que Supabase : `sub` = auth_user_id). En prod, on remplacera la vérif par les JWKS Supabase — interface identique.
  - `GET /v1/me` marche avec ce token. Permet de tester RBAC + `filter_by_city` sans Supabase.
- **Payments (Stripe)** → `PaymentProvider` stub :
  - `create_checkout_session()` renvoie une fausse URL + un `session_id` factice.
  - **`POST /v1/dev/stripe/complete`** (stub-only) simule le webhook : passe l'abonnement à `active` (ou émet le ticket). Permet de démontrer le **gate** localement.
- **Notifications (Brevo/Twilio)** → `NotificationProvider` stub :
  - `send()` n'appelle rien : il **rend** le message (template + locale) et **persiste** `notifications` + `notification_deliveries` (status `sent`, provider `stub`). (Canaux réels = J5+/TODO.)
- **Embeddings (BGE-M3)** → `EmbeddingProvider` stub : vecteur **déterministe** (hash du texte → vecteur de dim fixe, ex. 384), **aucun téléchargement de modèle**. Permet upsert + search Qdrant en local. Real BGE-M3 = `TODO(real)`.
- **Reranker (BGE-reranker)** → stub : score simple (ex. cosine déjà fourni par Qdrant / identité). Real = TODO.
- **LLM (Mistral : structuration scraping, traduction, explication reco)** → stub : pas d'appel réseau. Traduction stub = marque la locale (`[en] ...`) ; explication reco = phrase template ; structuration scraping = parse le fixture. Real = TODO.
- **Scraper adapter** → en stub, l'adapter lit un **fixture local** (`backend/tests/fixtures/sources/*.html|json`), **jamais de site réel**.

> Règle : le code « réel » (Supabase JWKS, Stripe SDK, Brevo API) est **structuré mais non activé** ; un commentaire `# TODO(real): ...` + l'interface prête. Aucun appel réseau externe en mode stub.

## .env.example (à générer, valeurs locales)
```
INTEGRATIONS_MODE=stub
DATABASE_URL=postgresql+psycopg://newhere:newhere@localhost:5432/newhere
JWT_SECRET=dev-only-change-me
API_VERSION_DEFAULT=1
SENTRY_DSN=
QDRANT_URL=http://localhost:6333
# real-mode placeholders (unused while INTEGRATIONS_MODE=stub):
SUPABASE_URL=
SUPABASE_JWKS_URL=
STRIPE_SECRET_KEY=
STRIPE_PRICE_MONTHLY=
STRIPE_PRICE_SEMIANNUAL=
BREVO_API_KEY=
```
Le `.env` réel reste gitignoré ; committer seulement `.env.example`.

## Conventions transverses (invariants CLAUDE.md)
- API sous header de version (`X-API-Version`, défaut 1) ; URLs non versionnées.
- Erreurs = **RFC 9457 Problem Details** (`application/problem+json`, champ `code` stable) ; handler central FastAPI.
- **Deny-by-default** ; tout accès city-scoped passe par le helper **`filter_by_city(query, current_user.city_id)`** ; tests de perms.
- Tous les timestamps **UTC**. Sécurité : pas de secret en dur.
- Front : Tailwind + shadcn, **design tokens en CSS variables**, routes **role-gated + lazy** (user/partner/admin dans la même app).
- Abstraction analytics `track(event, props)` (stub : log).

## Seed (idempotent, `backend/app/db/seed.py` + cible make/script)
- 1 city : Montpellier (`fr`, tz `Europe/Paris`).
- Taxonomie `categories` initiale (~10 slugs : concert, networking, sport, outdoor, food, art, tech, lgbt, family, nightlife).
- Users dev : 1 `user` (abonné actif en stub), 1 `admin` (super_admin), 1 `partner_admin` + son organisation/partner.
- 1 event non-récurrent + 1 event hebdo → occurrences générées (horizon court en dev, ex. 8 semaines).

## Découpage en incréments (1 commit par incrément, tests/lint VERTS avant commit)
Commits en Conventional Commits, terminés par la ligne Co-Authored-By (cf règle harness).

**J1 — Foundation**
1. `chore: scaffold monorepo + docker-compose (postgres, qdrant) + .env.example + .gitignore`
2. `feat(backend): FastAPI app, /v1/health, header versioning, Problem Details handler, structured logging`
3. `chore(backend): SQLAlchemy base + Alembic init + 1ère migration vide qui passe`
4. `feat(frontend): RR7 + Vite + TS + Tailwind + shadcn init, design tokens, app-shell, routes role-gated lazy (stubs)`
5. `ci: lint+test backend & frontend, secret-scan`
6. `feat: analytics track() stub (front+back)`
DoD J1 : `docker compose up` OK, `/v1/health` vert, `alembic upgrade head` OK, page shadcn rendue, CI verte.

**J2 — Auth / profil / RBAC / tenancy / taxonomie**
7. migration `cities, users, user_profiles, user_roles, organizations, organization_members`
8. AuthProvider stub + `/v1/dev/login` + middleware JWT + `/v1/me`
9. authz deny-by-default + `filter_by_city` + tests de permissions
10. `categories` (migration + seed) + `GET /v1/categories`
11. profil CRUD (catégories, interests, spoken_languages, locale) + i18n scaffold fr/en/es
12. seed dev (city/users/partner/catégories)
DoD J2 : signup/login stub → profil ; requête city-scoped étanche ; `/v1/me` rôles ; tests verts.

**J3 — Events / occurrences / capacité / check-in**
13. migration `events, event_occurrences, event_categories, images, sources, scraped_events(stub minimal)`
14. récurrence présets + génération d'occurrences (horizon borné) + service
15. CRUD event (admin/partner) + listing + détail (occurrences/images/catégories)
16. inscription par occurrence (unique compte/email) + annulation + capacité/sold-out 409
17. check-in QR (occurrence) + présence manuelle admin
18. tests d'acceptation clés (cf `08-acceptance-tests.md`) pour ce périmètre
DoD J3 : event hebdo → occurrences → inscription → sold-out → check-in (QR + manuel), tests verts.

**J4 — Abonnement (gate) + paiements + iframe public (mode stub)**
19. migration `subscriptions, subscription_events, event_orders, event_tickets, payment_events, promo_codes, promo_code_redemptions`
20. PaymentProvider stub : checkout abonnement (monthly/semiannual) + ticket ; `POST /v1/dev/stripe/complete` simule le webhook (abo → active / ticket émis)
21. **access gate** middleware : 402/403 sans abo actif, exceptions auth/billing/account/health/`/public/*` (ADR-016)
22. calcul de prix : remise abonné `member_discount_pct` + **cumul promo** (ADR-025) ; promo en stub (discount local, `stripe_coupon_id` factice)
23. surface `/public/*` : détail event public + register/checkout anonyme (nom+email+`match_opt_in`, prix facial, sold-out, `user_id` null) + widget iframe minimal
24. tests : gate effectif, remise abonné, checkout anonyme `user_id=null`, cumul promo
DoD J4 : payer (stub) → app déverrouillée ; ticket avec remise ; checkout anonyme iframe OK ; tests verts.

**J5 — Reco + notifications + squelette ingestion (mode stub)**
25. migration `embedding_jobs, indexed_entities, notifications, notification_deliveries, notification_preferences, message_templates, content_translations, event_participants, sources(si pas déjà), scraped_events`
26. EmbeddingProvider stub + worker FastAPI : embed des events publiés → upsert Qdrant (payload city_id/catégories/langues/dates) ; Qdrant via compose
27. `GET /v1/recommendations/events` : retrieval Qdrant (filtre `city_id`) + rerank stub + explication stub ; **cold-start** = events populaires de la ville
28. NotificationProvider stub + `notification_preferences` + `message_templates` ; canal email stub (rend + persiste deliveries) + liste in-app ; création d'une notif de reco localisée
29. ingestion : contrat normalisé (pydantic) + `POST /internal/scraped-events` (validation) + 1 adapter `scraper` **fixture-based** + file de review admin (approve/reject) ; dedup/traduction stub
30. tests : reco = publiés + city-scoped ; notif channel-agnostic + opt-out respecté ; ingestion valide le contrat ; review publie l'event
DoD J5 : onboarding → reco → notif email (stub, visible en in-app/log) → 1 event fixture ingéré → review → publié → apparaît dans la reco. Tests verts.

## Priorité (si le temps manque)
- **Qualité de J1→J3 d'abord** : ne jamais dégrader la fondation pour gagner de la surface en J4/J5.
- Chaque commit doit laisser le build **vert**. Préférer une tranche cohérente finie à plusieurs features à moitié.
- Ordre de sacrifice en J4/J5 : promo codes → explication LLM de la reco → squelette ingestion (les events créés à la main suffisent à démontrer la reco).

## Stop conditions (→ NIGHT-REPORT.md, puis continuer sur le reste si possible)
- Outil/prerequis manquant sur la machine.
- Besoin d'un secret/compte externe réel (Stripe/Supabase/Brevo/Meta).
- Choix produit non tranché (cf `question-to-newhere.md`).
- Test rouge non trivial après 2 tentatives → committer l'état en `wip:` + noter.
- Ne jamais : appeler un service externe réel, créer un compte, modifier hors du repo, `git push` (pas de remote demandé), supprimer des données.

## NIGHT-REPORT.md (à écrire en fin de run)
Sections : ✅ Fait (avec commits, par jour J1→J5) · ⛔ Bloqué (raison) · 🔌 À brancher par l'humain (passer les stubs en réel : Supabase Auth/Stripe/Brevo/Meta/DNS + modèles BGE/Mistral) · 🔍 À vérifier · ⏭️ Suite (matching M8, WhatsApp, scraping multi-sources réel, offres/broadcast, observabilité/backups/deploy).
