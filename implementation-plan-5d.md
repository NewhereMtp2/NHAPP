# NewHere — Plan d'implémentation 5 jours

> Sprint d'amorçage. Objectif : un **squelette vertical démo-able** traversant la boucle cœur
> (auth → abonnement → onboarding → découverte d'events → inscription → check-in → reco + notif email),
> en respectant les invariants du `CLAUDE.md`. Ce n'est **pas** le MVP complet (cf `10-backlog.md`).

## Hypothèses
- 1 dev full-stack fortement assisté IA, ~5 jours pleins.
- Supabase (Postgres + Auth) cloud prêt ; Stripe en mode test ; compte Brevo ; repo vide.
- On suit le brain (`project-brain/`) et le `CLAUDE.md` ; toute déviation = un ADR.

## Périmètre
**Dans le sprint (J1–J5)** : Milestone 0 (foundation), 1 (auth/profil/RBAC/tenancy/taxonomie), 2 (events+occurrences+capacité+check-in), 6/6b (abonnement gate + Stripe + iframe public), un sous-ensemble de 4/5 (reco + notif email/in-app).

**Différé (sprints suivants)** : matching post-event (M8), WhatsApp/Twilio (M5, lead-time), scraping complet (M3, juste un squelette), offres & broadcast (M7), observabilité/backups/multi-env deploy (M9–11), promo codes (stretch).

## À lancer en parallèle dès J1 (async, chemin critique)
- **Vérification Meta business + sender WhatsApp Twilio** + soumission des **templates** (ADR-020) — lead-time long, le canal WhatsApp se code plus tard.
- **Auth domaine email Brevo** (SPF/DKIM/DMARC) + warm-up.
- **Compte Stripe** (produits : plan mensuel + 6 mois ; mode test).
- **DPA providers** (Twilio/Brevo) + revue résidence EU (ADR-020/03).
- Trancher la **question revenus events payants partenaires** (`question-to-newhere.md` #1) — bloque les events payants *partenaires* à J4 (les events payants *NewHere* peuvent avancer en supposant « NewHere encaisse »).

---

## Jour 1 — Foundation / walking skeleton (Milestone 0)
**But** : l'app démarre en local, migrations OK, une page rendue, contrats transverses en place.
- Monorepo : `frontend/`, `backend/`, `infra/`. Docker Compose (frontend, fastapi, qdrant, n8n, traefik).
- Backend FastAPI : `/health`, **header versioning** (ADR-034), **handler RFC 9457 Problem Details** (ADR-035), logs structurés, hooks Sentry.
- **Alembic + SQLAlchemy** base ; connexion Postgres via pooler Supabase + rôle applicatif (ADR-021).
- Frontend RR7 SPA + Vite + **Tailwind + shadcn/ui** init, **design tokens (CSS vars)**, app-shell, **routes role-gated + lazy** (ADR-032/037).
- `.env.example` + squelette **Ansible Vault** (ADR-033) ; CI (lint/test + secret scanning).
- Abstraction analytics **`track(event, props)`** stub (ADR-038).
- **DoD** : `docker compose up` → `/health` vert, page shadcn rendue, `alembic upgrade` passe, CI verte.

## Jour 2 — Auth, profil, RBAC, tenancy, taxonomie (Milestone 1)
**But** : un user s'inscrit, crée son profil, le scoping tenant et le deny-by-default sont effectifs.
- Intégration **Supabase Auth** (email+password / magic link) ; middleware FastAPI (validation token) ; `GET /me` (rôles agrégés).
- Migrations : `cities`, `users`, `user_profiles`, `user_roles`, `organizations`, `organization_members`.
- **Authz deny-by-default** + helper **`filter_by_city`** + tests de permissions (ADR-014).
- Profil CRUD : préférences catégories (taxonomie), interests, **spoken_languages**, **locale** (ADR-019/030/022).
- `categories` : seed + `GET /categories`. Scaffold i18n fr/en/es (UI + locale).
- **DoD** : signup → profil → une requête city-scoped ne fuit pas d'autre ville ; `/me` renvoie les rôles ; tests authz verts.

## Jour 3 — Events + occurrences + capacité + check-in (Milestone 2)
**But** : créer un event (récurrent ou non), générer ses occurrences, s'y inscrire, check-in.
- Migrations : `events` (définition), `event_occurrences`, `event_categories`, `images`.
- **Récurrence présets** (hebdo/mensuel) + génération d'occurrences sur **horizon borné** + job de prolongation (stub) (ADR-031).
- CRUD event (admin/partner), listing, **détail** (occurrences + images + catégories).
- **Inscription par occurrence** (unique idempotent compte/email), annulation ; **capacité/sold-out 409** (ADR-018).
- **Check-in** : QR par occurrence (auto-scan) + présence manuelle admin (ADR-023).
- **DoD** : event hebdo → occurrences générées → inscription à une date → sold-out OK → check-in (QR + manuel) OK.

## Jour 4 — Abonnement (gate) + Stripe + iframe public (Milestones 6 / 6b)
**But** : l'app est verrouillée derrière l'abonnement ; achat de ticket ; checkout anonyme iframe.
- Migrations : `subscriptions`, `subscription_events`, `event_orders`, `event_tickets`, `payment_events`.
- **Stripe Checkout abonnement** (mensuel / 6 mois) + webhook → met à jour l'abonnement ; **gate** sur les endpoints app (402/403) avec exceptions (ADR-016).
- **Ticket** : checkout par occurrence (prix abonné = remise %), `event_orders`/`event_tickets`.
- **Surface publique `/public/*`** : `GET /public/events/{slug}` + **register/checkout anonyme** (nom+email, `match_opt_in`), prix facial, sold-out (ADR-017) ; widget **iframe**.
- *(Stretch)* `promo_codes` + coupon Stripe miroir (ADR-025).
- **DoD** : payer l'abonnement → app déverrouillée ; acheter un ticket (remise abonné) ; checkout anonyme iframe → `user_id` null.

## Jour 5 — Reco + notifications + squelette ingestion (sous-ensemble M4/M5/M3)
**But** : recommandations basiques + notif email/in-app + une source scrappée bout-en-bout. Polish démo.
- **Qdrant** local + `embedding_jobs`/`indexed_entities` + worker **embedding BGE-M3** (service FastAPI) + upsert ; payload event (city_id, catégories, langues, dates…).
- **`GET /recommendations/events`** : retrieval Qdrant + **rerank BGE-reranker-base** + explication Mistral Small (ADR-028) ; fallback cold-start (events populaires ville).
- **Notifications** : `notifications`/`notification_deliveries`/`notification_preferences` + **canal email (Brevo)** + liste in-app ; localisé (ADR-022). *(WhatsApp différé.)*
- **Ingestion (squelette, ADR-036)** : table `sources` + contrat normalisé + **1 adapter `scraper`** + `/internal/scraped-events` (validation) + file de review admin.
- Polish UI (états vides/erreurs via Problem Details), passe sur les acceptance-tests clés (`08`).
- **DoD** : onboarding → reco d'events pertinents → notif email de reco → 1 event scrappé arrive en review admin → publié → visible.

---

## Risques & dépendances
- **5 jours = ambitieux** : J4 et J5 sont chargés ; en cas de retard, sacrifier d'abord *promo codes*, puis le *squelette ingestion* (events créés à la main suffisent à démontrer la reco), puis l'*explication LLM* de la reco.
- **WhatsApp** n'est pas dans les 5 jours (lead-time) — d'où le kickoff async J1.
- **Revenus partenaires** (`question-to-newhere.md` #1) bloque uniquement les events payants *partenaires*.
- **Matching post-event** (gros morceau, M8) volontairement hors sprint — c'est la priorité du sprint suivant.

## Après les 5 jours (ordre suggéré)
Matching post-event (M8) → WhatsApp/Twilio + templates (M5) → ingestion complète multi-sources (M3) → offres & broadcast (M7) → observabilité/analytics Mixpanel (M9) → backups + staging/prod Ansible (M10/M11).
