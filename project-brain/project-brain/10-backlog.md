# 10 - Backlog

## Build status (2026-06-10)

Vertical slice built (stub/self-hosted; see `NIGHT-REPORT.md`, `EXPLORATION.md`). Marker: ✅ done · 🟡 partial · ⬜ todo.

- ✅ **M0 Foundation** — monorepo, docker-compose, FastAPI (header versioning, Problem Details, structured logging), Alembic, RR7 SPA + Tailwind/shadcn + tokens, role-gated lazy routes, CI + secret-scan, `track()`. (Sentry/Ansible skeleton ⬜.)
- ✅ **M1 Auth/profile/RBAC** — self-hosted **GoTrue** (ADR-039) + `POST /auth/sync`, `/me`, profile CRUD, deny-by-default RBAC + `filter_by_city`, orgs/memberships. (Stub `/dev/login` for offline tests; `DevAuthProvider` accepts both.)
- ✅ **Tenancy mono-ville (ADR-057)** — seam `app/core/tenancy.get_current_city()` (config `ACTIVE_CITY_SLUG` → host plus tard) ; provisioning + create event/partner auto-assignés à la ville active (`city_id` optionnel) ; UI ville **cachée** (sélecteurs/bouton démo retirés, `GET /admin/cities` gardé inutilisé). Colonnes `city_id` conservées (RLS-ready). (Différés : routing par domaine réel, switch admin multi-ville, offres cross-ville `is_global`.)
- 🟡 **M2 Events** — events+occurrences, recurrence/horizon, listing/detail, admin+partner create, registration (idempotent), capacity/sold-out 409, **check-in (QR self + manual, method shown)**, **cancel-occurrence** (refund list → `admin_audit_logs`, notif inscrits, libère la capacité ; ADR-031), **rolling horizon job** (`/internal/occurrences/extend-horizon`, cron hebdo), **edit-definition régénère les traductions** (helper `services/translations.py` idempotent ; appelé à la création + à l'édition title/description ; ADR-022), **dates explicites/personnalisées** (`occurrences:[{start_at}]` → N occurrences arbitraires, non-récurrent ; toggle UI ; ADR-031 amendé). (Edit-applies-to-all occurrences au-delà des dates : N/A — occurrences dérivées ; RRULE + add/remove occurrence post-création différés.)
- 🟡 **M3 Scraping** — normalized contract + `sources` + fixture adapter + **adaptateur `api` réel Opendatasoft** (field-map piloté par config, source Occitanie filtrée Montpellier ; ADR-036) + `/internal/scraped-events(/raw)` + `/internal/sources/{id}/run` + admin review (approve/reject, file de modération avec source/date event/date scrap) + **dedup par embeddings** (cosine vs events publiés de la ville, seuil `DEDUP_SIMILARITY_THRESHOLD`, fallback titre-exact ; ADR-029) + **catégorisation+structuration LLM** (`classify()`/`structure()` seam Mistral, `LLM_MODE` ; ADR-054/019) + **idempotence + fetch incrémental + pagination** (skip par `source_url` déjà ingéré ; `min_date_field` → `date_debut >= today` ; pagination par `offset` (pages de 100, plafond `max_records`, fenêtre ODS 10k, troncature loguée) ⇒ re-run/cron sûrs, *tous* les events à venir, pas de doublons ni de re-coût LLM ; ADR-036) + indexation Qdrant à l'approbation + tags d'intérêt + image externe + translation stub + **vue back-office des sources** (`GET /admin/sources` : statut/planif/dernier run/compteurs scrappés + bouton « Lancer » `POST /admin/sources/{id}/run` ; nav `Sources`) + **seed upsert** de la source (rafraîchit le `config`, pas de doublon) + **planification réelle** (`POST /internal/sources/run-due` honore le cron `schedule` par source via `croniter` ; **timer systemd** déployé par Ansible — `newhere-scrape.{service,timer}`, tick quotidien 07:05 UTC, gated `enable_scrape_timer` ; cadence hebdo/source étalée sur des jours distincts ; ADR-036). (Real scraper Crawl4AI/Playwright + n8n cron si besoin retries/observabilité, near-dup sémantique en `ML_MODE=real`, refresh d'une row pending modifiée à la source ⬜.)
- 🟡 **M3b i18n** — UI fr/en/es scaffold, `content_translations` + LLM-stub translation on approval/édition. **Plomberie locale câblée** : `/me` expose `locale`, `<LocaleSync>` applique `users.locale` à l'UI, sélecteur de langue (`<select>` natif) persisté via profil + `localStorage`, `<html lang>` dynamique. (Extraction des ~280 chaînes hard-codées + real LLM ⬜.)
- 🟡 **M4 Reco** — Qdrant + embedding worker + `GET /recommendations/events` (retrieval + **rerank cross-encoder** + localized explanation + cold-start) + **digest hebdo** (ADR-051) + **serving réel câblé** (TEI BGE-M3/reranker via providers HTTP, reranker dans `recommend()`, Mistral exemple-type ; ADR-052 — `make up-ml` + `INTEGRATIONS_MODE=real`) + **curation back-office** (ADR-069 : `POST /admin/recommendations/compute` → matchs par membre avec **score d'affinité %**, écran `/admin/recommendations` sélection membre×event, `POST .../send` → email via la couche notif, anti-spam par-event ; WhatsApp = canal futur). (Reste : faire tourner les modèles + clé Mistral = infra/credentials ; orientation event→users, WhatsApp/push reco ⬜.)
- 🟡 **M5 Notifications** — tables + preferences + in-app list + **dev email transport → Mailpit** with **MJML** templates (ADR-040). (Real Brevo/Twilio, WhatsApp templates, phone OTP, retries ⬜.)
- 🟡 **M6 Payments** — subscription checkout + access gate (402) + member discount + promo stacking + ticket checkout (Stripe-stub `/dev/stripe/complete`), **+ real Stripe câblé offline (ADR-058)** : `StripePaymentProvider` (Checkout hosted — Price statique abos, `price_data` dynamique billets), webhook signé idempotent réutilisant `complete_*`, miroir de coupon (`create_promo` + `/admin/promos`), TVA via Tax Rates manuels (TTC), mode par-domaine `PAYMENT_MODE` ; tout testé en mockant le SDK `stripe`. **+ annulation d'abonnement en fin de période (ADR-059)** : `POST /account/cancel-subscription` + `GET /account/subscription`, `cancel_at_period_end`/`canceled_at` sur `subscriptions`, seam `cancel_subscription` (stub no-op / Stripe `Subscription.modify`), webhook `customer.subscription.deleted` → `status='canceled'`, UI section « Abonnement » sur `/app`. **+ test mode réel câblé (ADR-066)** : clés `sk_test_`/`PAYMENT_MODE=real` dans `backend/.env`, tâche VSCode `stripe listen` (kill+relaunch, forward→:8000), **email de confirmation d'achat** (MJML fr/en/es ; membre via notif/dispatch, anonyme FR direct ; câblé dans `complete_order`), **redirection front vers le Checkout hosté** en mode real (`completeOrRedirect`, détection par URL), story `test_paid_event_purchase_journey` (mock SDK), **Prices abos idempotents** (`make stripe-prices` → `ensure_prices` par `lookup_key`, catalogue `SUBSCRIPTION_PLANS` TTC : mensuel 9,99 € / 6 mois 47,95 € −20 % ; créés dans le compte test). (Reste : `STRIPE_WEBHOOK_SECRET` via `stripe listen` + **renouvellements** + UI promo admin + re-skin Boulevard des emails ⬜.)
- ✅ **M6b Public iframe** — public event detail + anonymous register/checkout (user_id null) + minimal widget. (Rate limiting ⬜.)
- ✅ **M7 Offers/partners** — partner profile + dashboard + invitation onboarding (ADR-041) + admin members + **offers** (CRUD ADR-046, member listing, redemption ADR-027, partner usage counter, **back-office broadcast** ADR-026).
- ✅ **M8 Matching** — participants au check-in + liste privacy-gated + intents typés + réciprocité + notify localisé (ADR-024/047) + UI membre + note 1-5 (ADR-027) + **match anonyme magic-link** (ADR-049) + block/report + modération admin + **prompt post-event « tu peux matcher »** (orga + balayage interne `/internal/match-prompts/run`, idempotent `prompted_at`) + **match-notif anonyme** (email/FR), ADR-050 + **landing front `/match?token=`** + **refonte participant-first** (ADR-024 amendé : `event_participants` = table unique de présence, gratuit OU payé, créée à l'inscription/au paiement ; `event_registrations`/`event_tickets` supprimées ; `event_orders` = paiement seul ; un acheteur de billet est désormais un attendee de 1er ordre — check-in, vue orga, matching ; matching filtre `attended`) + **opt-in matching par event** (`/occurrences/{id}/matchable`, checkbox UI) + **reveal des coordonnées au match** (phone/whatsapp/telegram/instagram du profil gated par `social_visibility`, email pour les anonymes ; dans `GET /matches` + la notif ; `contact_of`). (Reste optionnel : canal WhatsApp, branchement cron au deploy.)
- ✅ **RGPD self-service** (ADR-015/053) — `GET /account/export` (dump JSON) + `POST /account/delete` (anonymisation immédiate : tombstone scrubbée, données perso supprimées/anonymisées, comptable retenu). UI « Données & confidentialité » sur `/app`. (Archive téléchargeable async, crypto-shred ⬜.)
- 🟡 **Admin back-office** (ADR-055) — amorce **read-only** isolée : `/admin/dashboard` (KPI), paiements (revenu par event + abonnements + récap), observabilité rencontres (funnel par event + matches membres), membres (recherche), journal d'audit. City-scoped, calculé à la volée. UI = onglets sur `/admin`. (Actions admin, séries temporelles, export CSV ⬜.)
- ⬜ **M9 Observability** (partial: structured logs/health) — todo.
- 🟡 **M10 Backups** (ADR-056) — `infra/playbooks/backup.yml` (dump logique Postgres + tar assets MinIO ; Qdrant skippé car rebuildable, ADR-006) + `restore.yml` (**drill non destructif** dans une DB scratch + assert) ; **validé sur la VM** (dump 162K → restore = 42 tables). (Copie off-site rclone/S3 + timer systemd au déploiement ⬜.)
- 🟡 **M11 Deploy** (ADR-056) — **stack complète conteneurisée** (`backend/Dockerfile` + `frontend/Dockerfile` nginx + `infra/compose.prod.yml` : Traefik + GoTrue/MinIO réels + back) déployée par **Ansible** (`bootstrap`/`deploy`) et **validée bout-en-bout sur VM Multipass** (Docker→rsync→build→migrate→up ; front 200, parcours auth GoTrue→`/auth/sync`→`/me` OK). Traefik **file-provider** (docker-provider KO avec Docker récent). **+ Ansible Vault scaffoldé (ADR-033)** : template `infra/secrets/prod.vault.example.yml`, inventaire `infra/inventory/production.ini`, runbook deploy manuel dans `DEPLOY.md` (Vault chiffré committé, injecté en `-e @` ; mot de passe hors-repo). **+ CI GitHub Actions prête** (`.github/workflows/ci.yml` : Postgres service, lint/typecheck/migrate/test back, typecheck/lint/test/build front, gitleaks ; + garde-fou de drift OpenAPI ADR-060) — tourne dès le push sur un remote GitHub. (Reste : créer le Vault chiffré réel + provisionner le VPS ; TLS Let's Encrypt sur vrai domaine, registry, zero-downtime ⬜ ; vrai VPS EU = même playbook, autre inventory.)
- ✅ **Object storage**: MinIO (ADR-039) + presigned uploads endpoint + **image-attach** (`POST/DELETE /images`, events & offres, cover sur cards) + UI (presign→PUT→attach) sur le surface partenaire.
- ✅ **Frontend data layer (ADR-044)**: TanStack Query câblé sur **toutes** les surfaces (`/app`, check-in, `partner`, `admin`, `public-event`, `partner-accept`, `checkin-scan`). Restent en `apiFetch` brut uniquement les commandes non-cacheables / loaders RR (cf. ADR-044 consequences).
- 🟡 **E2E navigateur md-driven (ADR-061)**: fondation posée — harnais Playwright `frontend/e2e/` (config, `helpers/auth.ts` login **GoTrue réel**, `helpers/seed.ts` setup API, `selectors.ts`), workflow `.md → .ts` (template + scénario exemple `member-subscribes-and-unlocks` **vert en live**), smoke d'auth, `CONVENTIONS.md` (data-testid à câbler pendant le design-system), `TRACEABILITY.md` (critère↔story↔E2E), job CI **séparé** `e2e.yml` (stack complète + rapport HTML/traces), `typecheck:e2e` dans la CI rapide. (Reste : écrire les parcours au fil des UIs — match cross-user, anonyme→match, partenaire→redeem… ; un `POST /dev/seed` stub pour le seed déterministe ⬜.)
- ✅ **Types partagés back↔front (ADR-060)**: codegen `openapi-typescript` depuis l'OpenAPI FastAPI (`make types` → `frontend/src/lib/api-types.ts`, alias `Schemas[...]`) ; ~30 interfaces dupliquées de `src/lib/queries/*` remplacées par des types générés ; garde-fou de dérive dans `scripts/ci.sh` (régénère + `git diff --exit-code`). Source de vérité = schémas Pydantic. (Reste : typer les bodies de requête + l'enveloppe d'erreur, option `openapi-fetch` ⬜.)
- 🟡 **Architecture UI des 3 surfaces (ADR-062)** — routing imbriqué par surface + `AppShell` responsive partagé + nav mobile-first par audience + point de mapping DS unique (`app.css`). **Phase A (scaffolding DS-indépendant) faite** : `components/shell/` (`app-shell` header+nav+`Outlet`, `account-menu` dédupliqué, `nav-config` source unique des `NavItem`), nav mobile-first (end-user bottom-bar/top-nav ; partner+admin sidebar/drawer), `<ResponsiveTable>` (table `md+` / cartes empilées), `container` Tailwind, `data-testid` (`app-root`/`sign-out`/`account-menu`/`surface-nav*` dans `e2e/selectors.ts`), clés i18n de nav fr/en/es, tests vitest ; typecheck+lint+test+build verts, E2E intact (rien encore câblé). **Phase A.2 (primitives shadcn) faite** : 16 primitives posées via le skill (`card · input · label · select · textarea · dialog · sheet · tabs · dropdown-menu · badge · avatar · skeleton · sonner · table · tooltip · separator`, style new-york, tokens sémantiques → palette Boulevard auto) ; `AccountMenu`→DropdownMenu+Avatar et `ResponsiveTable`→Table shadcn (API inchangée) ; `<Toaster/>` (sonner, sans next-themes) câblé dans `root.tsx` ; polyfills jsdom Radix + `@testing-library/user-event` pour les tests d'overlay. **Phase B (monolithe→imbriqué) faite** : les 3 splats → layout route + child routes thin wrappés par `<AppShell>` — **admin** (`routes/admin/` : layout + dashboard/payments/matching/members/audit/content/partners/scraping/moderation, bloc `gestion` éclaté), **partner** (`routes/partner/` : layout résout le contexte + le partage via Outlet context ; dashboard/events/offers ; team/profile différés), **end-user** (`routes/app/` : layout porte le **gate 402** via `useEvents` 402 → carte « Abonnement requis » ; discover(index)/registrations/connections/offers/profile ; `DataPrivacySection` partagée gate↔profile ; chaînes E2E préservées). Monolithes supprimés. Vérifs : typecheck+lint+test(21)+build verts + smoke runtime (3 surfaces montent sans erreur). **Phase C pass 1 faite** : re-skin Boulevard de la surface **end-user** + cartes partagées (`EventCard`/`OfferCard`→`Card`+`Badge`+titres serif ; écrans app→headings serif/`Card`/`Badge` ; `msg`→`toast` sonner ; inputs profil→`Input` shadcn FormData gardé ; gate→`Card` dégradé marque). (Reste : revue UX **écran par écran** (collaboratif) ; re-skin partner/admin ; `window.confirm`→`Dialog` ; `<select>`→`Select` ; `Skeleton` ; recâbler le E2E quand repris ⬜.)

- 🟡 **Fondations design "Boulevard" (ADR-063)** — premier jet de DS issu du mockup client (partie user) mappé au **point unique** `src/app.css` : palette crème/encre + **marque rose** + accent navy (primary=encre, `--ring`=rose, radius 0.875rem, tokens de marque `--brand/-strong/-ink`, `--accent-blue`, `--success`, `--rating`, `--popover`) ; polices **auto-hébergées `@fontsource`** (pas de CDN Google — RGPD) Instrument Serif (`font-serif`) / DM Sans (`font-sans`) / JetBrains Mono (`font-mono`), importées dans `root.tsx` ; `tailwind.config` étendu (couleurs marque + `fontFamily`). **Inspiration visuelle only** : divergences mockup **non adoptées** (Free tier ✗ADR-016, Lou IA ✗hors-scope, friends-requests ✗ADR-024, annuaire services ≠ offres, en/fr→fr/en/es). (Reste : **re-skin écran par écran** = Phase C après le routing imbriqué Phase B ; logo ; helper `Eyebrow`/`PageHeader` ; primitives shadcn = Phase A.2 ⬜.)

- 🟡 **Admin /content — events paginés + créer/éditer (ADR-064/062)** — `GET /admin/events` paginé (offset+total, filtre first-party, corrige le bug du filtre client) + story ; front : liste paginée (`useNewhereEventsPage`, keepPreviousData), bouton « Créer » + « Modifier » par ligne → **Dialog** shadcn ; `EventForm` v2 (Input/Textarea/Label/Select shadcn, validation inline, `initialValues`+mode edit, FormData gardé) ; hooks `useEventDetail`/`useUpdateNewhereEvent` ; tests EventForm. **+ édition des occurrences** (ADR-031 amendé) : `PATCH /events/{id}` accepte `occurrences` (réconcilié par id : garder/ajouter/retirer) ; retrait **si vide seulement** (date avec inscrits → 409 `occurrence_has_participants` → flux cancel-occurrence), event garde ≥1 date (422 sinon) ; `OccurrenceResponse.participant_count` pour désactiver le retrait côté UI ; éditeur d'occurrences dans `EventForm` (mode edit) + story `test_event_occurrences_edit_journey`. **+ écrans admin séparés events / offres** (2 entrées de nav `nav.admin.events`/`offers`, routes `/admin/events` et `/admin/offers`, `content.tsx` supprimé) ; **parité offres** : `GET /admin/offers` paginé (ADR-064) + story, `OfferForm` v2 (shadcn + validation + `initialValues`), liste paginée + Dialog créer/éditer (`useNewhereOffersPage`/`useOfferDetail`/`useUpdateNewhereOffer`) ; `SelectField` partagé (hidden input + Select shadcn).

- 🟡 **Lieu + autocomplétion d'adresse events (ADR-065)** — `venue_name`/`address` surfacés dans `EventForm` (create+edit) + lien **Google Maps** (texte libre, sans clé) sur la page publique ; **autocomplétion Photon/OSM** proxifiée backend (`GET /geocode`, editor-only, provider stub/real via `geocoding_mode`, RGPD : le navigateur n'appelle pas le tiers) ; composant `AddressAutocomplete` (débounce + dropdown + attribution OSM) ; story `test_geocode_journey`. (Reste : Photon auto-hébergé, cache, coordonnées éditables via EventUpdate, pin/carte ⬜.)

- 🟡 **Pages "show event" membre + admin (ADR-067)** — front only (endpoints existants). **Membre** `/app/events/:slug` : en-tête + dates avec inscription/achat/annulation **par occurrence** (hooks `useRegisterToOccurrence`/`useBuyOccurrenceTicket` → choix de date) + toggle rencontres par date ; titre des cartes cliquable. **Admin** `/admin/events/:slug` : en-tête + stats (dates/inscrits/revenu net) + tableau des occurrences + **liste des inscrits** de la date (`useOccurrenceManage`) + lien « Gérer » vers `/occurrence/:id/checkin` (pas de duplication des actions) ; lien « Afficher » dans la liste admin. `data-testid="event-detail"`. (Reste : actions admin inline, endpoint admin agrégé, i18n des chaînes, garde-fou date passée déjà fait côté form ⬜.)

- 🟡 **Flux d'activité admin (ADR-068)** — events « grosses mailles » consultables par l'admin, **dérivés à la lecture** (pas de table d'events, pas de doublon Mixpanel). `GET /admin/activity?types=&limit=` fusionne : abonnements, inscriptions gratuites/payantes (email si pas de compte), events modérés (source si scrapé), offres (partenaire/NewHere), partenaires onboardés, intentions de match + matchs (qui↔qui), + rachats d'offre, suppressions RGPD, signalements, **scraping lancé/terminé** (nouvelle table **`job_logs`** écrite par le runner) et actions admin. City-scopé (scrape/admin = global, ADR-055). UI : route admin `audit` → **« Activité »** (chips de filtre + timeline, `useAdminActivity`). Story `test_admin_activity_journey`. **Différé : clic lien d'affiliation** (aucun tracking + redirections d'affiliation différées ADR-017 → mini-chantier `/r/{code}` + table de clics ; en attendant on montre les rachats d'offre). Aussi différé : event publié manuellement comme type distinct, pagination cursor, i18n des résumés.

## Milestone 0 - Project foundation

- Create monorepo or structured repos
- Add frontend app with React Router v7 + Tailwind + shadcn/ui, centralized design tokens via CSS variables (design-system-ready, ADR-032)
- Add FastAPI backend
- Set up Alembic migrations (FastAPI/SQLAlchemy owns the public schema, ADR-021); deploy runs alembic upgrade
- Add Docker Compose for local development
- Add environment variable templates (.env.example) + Ansible Vault for staging/prod secrets (ADR-033)
- App structure: single React app, role-gated routes, lazy-loaded partner/admin chunks (ADR-037)
- Product analytics abstraction `track(event, props)`; Mixpanel adapter later (ADR-038)
- API skeleton: header versioning (ADR-034), RFC 9457 Problem Details error handler (ADR-035), deny-by-default auth + filter_by_city query helpers (ADR-014)
- Frontend: global error boundary + problem+json handling + Sentry (ADR-035/028)
- Add basic CI checks (incl. secret scanning)
- Add Ansible infra skeleton

## Milestone 1 - Core auth and profile

- Configure self-hosted GoTrue (`supabase/auth`) + `POST /auth/sync` provisioning (ADR-039)
- Implement FastAPI auth middleware
- Implement /me endpoint
- Implement profile CRUD (preferred categories via taxonomy + free-text interests + spoken languages)
- Implement RBAC primitives
- Implement organizations and memberships

## Milestone 2 - Events MVP

- Seed controlled category taxonomy + GET /categories (ADR-019)
- Implement event model = definition + event_occurrences (every event has >=1 occurrence, ADR-031)
- Recurrence presets (weekly/monthly until date) + occurrence generation over a bounded horizon + rolling extension job
- Edit-definition-applies-to-all; cancel-one-occurrence produces refund list logged in admin_audit_logs (ADR-031)
- Multiple images per event/offer via the `images` table
- Registration idempotency: unique per occurrence by account and by email (ADR-017)
- Implement event listing
- Implement event detail
- Implement admin event creation
- Implement partner event creation
- Implement event registration
- Implement event capacity gauge + sold-out check (single optional capacity, confirmed-only count, ADR-018)
- Implement event check-in: QR self check-in + admin manual attendance (incl. anonymous tickets, ADR-023)
- Implement event visibility preferences

## Milestone 3 - Scraping and review

- Ingestion abstraction: normalized candidate contract + adapter interface + `sources` registry table + back-office source management (ADR-036)
- First `scraper`-type adapters (per site) implementing the contract
- Build n8n scraping workflow (triggers ingestion runs per source on schedule)
- Submit scraped events to FastAPI
- Store scraped events as pending review
- Build admin review UI
- Approve/reject scraped events
- Translate approved scraped events into fr/en/es (ADR-022)
- Duplicate detection: embedding similarity + city/date pre-filter, admin-confirmed, discards logged (ADR-029)

## Milestone 3b - Internationalization

- Localize the UI in fr/en/es; user locale setting (users.locale)
- content_translations table + LLM translation worker (Mistral Small)
- Auto-translate partner content on publish; fallback to source_locale
- Localize all push (templates per locale; free-text translated per recipient)

## Milestone 4 - Qdrant and recommendations

- Add Qdrant local service
- Define Qdrant collections
- Implement embedding job table
- Implement event embedding worker/workflow (BGE-M3 on CPU, ADR-028)
- Implement Qdrant upsert
- Implement recommendation endpoint (Qdrant retrieval + BGE-reranker-base; language overlap boost/filter, ADR-030)
- Add recommendation explanation field (Mistral Small)

## Milestone 5 - Notification abstraction

- Implement notification tables (incl. message_templates catalog)
- Implement notification preferences
- Implement email channel via Brevo (ADR-020)
- Implement WhatsApp channel via Twilio (ADR-020)
- Phone OTP verification before WhatsApp sends
- Author + submit WhatsApp templates for approval (event_reminder, recommendation, post-event match prompt, match notification, new offer) in fr/en/es
- Add in-app notification list
- Log delivery attempts (provider, provider_message_id, status callbacks)
- Add retry policy

### Pre-launch critical path (start early)

- Meta business verification + Twilio WhatsApp sender (long lead time)
- WhatsApp template approval by Meta
- Email domain auth (SPF/DKIM/DMARC) + sender reputation warm-up
- Provider DPAs (Twilio, Brevo) and EU data-handling review

## Milestone 6 - Stripe payments

- Implement subscription checkout (monthly and 6-month plans, no trial)
- Implement Stripe webhook handler
- Store subscriptions
- Implement app access gate (active subscription required on app endpoints)
- Implement event pricing: free checkbox, facial price, member discount percent
- Implement event ticket checkout (subscriber discounted price)
- Store event orders and tickets
- Implement promo codes (account_signup + event_payment, NewHere/partner-owned, mirrored Stripe coupon, ADR-025)

## Milestone 6b - Public embeddable checkout (iframe)

- Add public event detail endpoint
- Add anonymous register to free event
- Add anonymous ticket checkout (facial price, user_id null)
- Anonymous match opt-in checkbox at register/checkout (feeds is_matchable, ADR-024)
- Add rate limiting and abuse protection on public surface
- Build embeddable iframe widget for the WordPress corporate site (events-only, replaces billetweb)

## Milestone 7 - Offers and partners

- ✅ Implement partner profile
- ✅ Implement partner dashboard
- ✅ Implement offer creation (model + migration + partner CRUD, ADR-046)
- ✅ Implement offer listing (GET /offers member-scoped + /app section via Query hook)
- ✅ Implement offer redemption (POST /offers/{id}/redeem, idempotent, optional rating ADR-027)
- ✅ Add offer usage metrics (redemption_count + offer_redeemed analytics/log)
- ✅ Implement back-office offer broadcast (email free-text + WhatsApp template, localized, audience filters, ADR-026)
- ✅ **NewHere first-party content (ADR-048)** — ✅ `offers.partner_id` nullable (`NULL = NewHere`) + admin authors partnerless offers ; ✅ computed `publisher` block (partner | NewHere brand, config-driven) on events & offers + `PublisherBadge` UI ; ✅ **admin UI** « Contenu NewHere » sur `/admin` (créer event + offre NewHere) ; ✅ **`assert_can_set_privileged` guard + `is_featured`** sur events & offres (staff-only, 403 partner ; tri featured-first + badge « À la une »).

## Milestone 8 - Social matching and moderation

- ✅ Build event_participants on check-in (account paths; QR + manual; ADR-024/047)
- ✅ Implement participant visibility / matchable privacy (GET /occurrences/{id}/participants, opt-in gated)
- ✅ Implement post-event match list + typed match intents (POST /occurrences/{id}/match-intents, match_intents/matches tables)
- ✅ Reciprocal match detection + localized notification (email via notification layer; account-linked sides)
- ⬜ Anonymous match-only access via magic-link token (scoped, no subscription gate); anonymous participant population at ticket check-in; WhatsApp template channel for match notify
- Implement block user
- Implement report user
- Add admin moderation queue
- Consent disclosure that anonymous attendee names are shown to co-attendees
- Optional event rating after the post-event prompt (ADR-027)

## Milestone 9 - Observability

- Add structured FastAPI logging
- Add job logs
- Add webhook logs
- Add notification logs
- Add payment logs
- Add Uptime Kuma
- Add Sentry client-side error tracking (ADR-028)
- Add health endpoints

## Milestone 10 - Backups and restore

- Add PostgreSQL daily backup
- Add Qdrant daily snapshots
- Add n8n daily backup
- Add storage backup/export strategy
- Add rclone or object storage backup target
- Add Ansible backup playbook
- Test restore on staging

## Milestone 11 - Staging and production deploy

- Provision staging VPS with Ansible
- Provision production VPS with Ansible
- Deploy staging
- Run smoke tests
- Deploy production
- Document deployment procedure

## Beta (ADR-090)

- [x] Free tier behind `free_tier_enabled`; Premium = paid subscription; Coaching announced
- [x] Premium-only member prices with visible teasers; discount-only offers Premium
- [x] Beta questionnaire before sign-up (+ admin read API, GDPR export/erase)
- [x] Language chosen at sign-up, changed only from the profile
- [x] Profile: arrival situation + shared contact channels
- [x] Discover: Services & produits matched to the member
- [x] newhere.fr look (blue, Plus Jakarta Sans) + beta landing with logo
- [x] Staging app open to testers (wall kept on Mailpit/Qdrant)
- [ ] Admin screen to read beta questionnaires (API exists: `GET /admin/beta-surveys`)
- [ ] Open Premium checkout from the Formules card when pricing is decided

## Later

- SSR for event/partner/offer pages if SEO becomes important
- Event waitlist when sold out (notify on freed seat)
- Checkout-time seat hold / TTL reservation to prevent oversell
- Category taxonomy hierarchy (parent/child) and per-city category sets
- Public browsing of Offers & Services on WordPress + tracked affiliate-link redirects
- Native WordPress rendering of public pages (SEO) instead of iframe-only
- Anonymous -> account linking (merge prior tickets / participations / matches by email)
- Full-text event search (no `q` param at MVP)
- Email verification at signup (none at MVP)
- Mixpanel adapter wired to the analytics abstraction (ADR-038)
- Push notifications
- Native mobile app
- Advanced partner analytics
- ~~Partner payouts~~ — done (lot D3, ADR-108); ~~monthly commission invoices~~ — done (ADR-109)
- Advanced recommendation model
- Grafana/Prometheus
- SSO
- Multi-city expansion
