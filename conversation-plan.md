# Conversation Plan — Durcissement du project-brain NewHere

> Document de reprise. Dernière session : 2026-06-08.
> Objectif en cours : combler **pas à pas** les trous prioritaires du `project-brain`, en validant chaque décision avant écriture.

---

## 1. Contexte

- **Produit** : NewHere — découverte d'événements locaux, mise en relation autour des events, offres partenaires, notifications multi-canal (WhatsApp/email/push/in-app).
- **Brain** : `project-brain/project-brain/*.md` (00-vision → 10-backlog). 11 fichiers, bien structuré.
- **Stack cible** : Frontend React Router v7 (SPA), FastAPI (cœur métier), Supabase/PostgreSQL (source de vérité), Qdrant (index dérivé), n8n (automation only), Stripe, Docker Compose + Ansible sur VPS.
- **Working dir** : `/data/repositories/herenew/mono-repo` (pas un repo git).

## 2. Décision OpenViking (tranchée)

- OpenViking (ByteDance/Volcano Engine) = **context database runtime pour agents IA** (mémoire/RAG/skills, paradigme filesystem L0/L1/L2). Projet jeune (v0.2→v0.3 en quelques mois).
- Usage visé par le user : **(A) contexte des agents de dev** (donner le brain aux agents qui codent).
- **Conclusion : OpenViking déconseillé pour cet usage.** C'est un outil runtime appliqué à un problème de doc. Pour du dev-time, le brain markdown en git + un `CLAUDE.md` (invariants en règles dures) + discipline ADR est plus fiable et coûte ~0.
- **À garder en tête** pour un usage (B) futur = couche RAG/reco *produit*, où il faudrait l'évaluer vs Qdrant (ADR-006), avec vigilance résidence données EU / self-host.
- **Action différée → ✅ FAITE (2026-06-09)** : `CLAUDE.md` racine écrit (`/data/repositories/herenew/mono-repo/CLAUDE.md`) — index du brain + invariants en règles dures + stack + conventions ADR.

## 3. Analyse initiale du brain (verdict : solide)

### Trous prioritaires identifiés
1. **Modèle géographique** — manquant → ✅ TRAITÉ (étape 1)
2. **RBAC** — rôles dans specs sans support data model → ✅ TRAITÉ (étape 2)
3. **RGPD / suppression de compte** — quasi absent → ✅ TRAITÉ (étape 3)
4. **Frontière gratuit/premium** — non définie → ✅ TRAITÉ (étape 4)
5. **Taxonomie interests/catégories** — texte libre, non relié → ✅ TRAITÉ (étape 6)
6. **Capacité / inventaire events** — pas de sold-out/quota → ✅ TRAITÉ (étape 5)
7. **Providers WhatsApp + email** — non choisis (lead-time long) → ✅ TRAITÉ (étape 7)
8. **Migrations & ownership schéma** — Alembic vs Supabase non tranché → ✅ TRAITÉ (étape 8)

**→ Tous les trous prioritaires (#1–#8) sont traités. Reste : passe finale des ripples + `CLAUDE.md` racine.**

### Points flous (moins urgents, non encore traités)
- Double source opt-ins notifs : `user_profiles` vs `notification_preferences` → fusionner/hiérarchiser.
- Images event : specs pluriel vs `image_url` singulier.
- Recherche plein-texte events (pas de param `q`).
- Reco : modèle d'embedding + reranker non précisés, cold-start non traité.
- Vérification du téléphone (OTP) → ✅ traité avec l'étape 7 (OTP avant envoi WhatsApp, ADR-020).
- Admin app : même SPA/Supabase Auth ou séparée ?
- Idempotence inscription : contrainte unique (event_id, user_id) ?
- Instrumentation des success metrics (analytics).
- Versioning d'API (`/v1`) + format d'erreur standard.

## 4. Décisions prises & écrites (étapes 1–4)

### Étape 1 — Géo / tenant ✅
- **Décision user** : « un tenant par grosse ville », matérialisé **logiquement** (`city_id`), **mono-déploiement** (pas 1 deploy/ville).
- Écrit : `05` (table `cities` = villes lancées seulement ; `city_id` sur users/events/partners/offers ; lat/long exact sur events). `09` **ADR-013**.
- Pas de PostGIS au MVP, pas de géoloc user (différés).

### Étape 2 — RBAC ✅
- **Décision user** : admins **city-scoped possible** (`city_id` nullable sur les rôles plateforme).
- Écrit : `05` (table `user_roles` : `admin`/`super_admin`, `city_id` nullable, `granted_by`, unique(user_id,role,city_id) ; `organization_members.role` contraint à `partner_admin`/`partner_member`). `09` **ADR-014** (2 natures de rôles, permissions mappées **en code**, `user` implicite, `super_admin` global).

### Étape 3 — RGPD ✅
- **Décision user** : **anonymisation immédiate** (pas de période de grâce).
- Écrit : `05` (`status` + `deleted_at` sur users ; tables `consent_records` append-only + `account_deletion_requests`). `06` (`GET /account/export`, `POST /account/delete`). `03` (droits RGPD + politique de rétention chiffrée). `09` **ADR-015**.

### Étape 4 — Modèle d'accès & pricing ✅ (la plus transverse, 7 fichiers)
- **Décisions user** :
  - Abonnement = **porte d'entrée de TOUTE l'app** (hard paywall, pas de free tier, **pas de feature-gating**).
  - **Pas d'essai** — paiement immédiat au sign-up. Un seul plan mensuel.
  - Event pricing : remise abonné en **% (`member_discount_pct`)** + checkbox `is_free` + `price_cents` facial.
  - **Iframe publique anonyme DANS le MVP** : un anonyme browse un event sur le site corporate et s'inscrit/paie sans compte (toujours au prix facial, jamais la remise abonné). `event_orders.user_id`/`event_tickets.user_id` déjà nullable.
  - Partners : lien d'activation, **pas de paiement au MVP** (abonnement partner plus tard).
- Écrit : `05` (is_free/price_cents/member_discount_pct), `02` (gate d'accès + règles pricing + checkout iframe), `06` (principe gate + section `/public/*`), `07` (onboarding abonnement obligatoire + flow iframe), `00` (scope MVP), `09` **ADR-016** + **ADR-017**, `10` (Milestone 6 ajusté + nouveau **6b** iframe public).

### Étape 5 — Capacité / inventaire events ✅
- **Décisions user** : jauge unique `events.capacity` (null=illimité, pas de types de billets) ; comptage **live, tickets/inscriptions confirmés seulement** (oversell léger accepté, pas de hold au checkout) ; **waitlist en backlog**.
- Écrit : `05` (champ `capacity` + section "Capacity counting"), `02` (section capacité/sold-out), `06` (`seats_remaining`/`is_sold_out` + 409 `event_sold_out` sur register/checkout app & public), `09` **ADR-018**, `10` (Milestone 2 + items "Later" waitlist & seat-hold).

### Étape 6 — Taxonomie interests/catégories ✅
- **Décisions user** : interests texte libre (signal embedding seulement) **distincts** des `categories` contrôlées (filtre/matching) ; **table DB `categories`** admin-gérable ; **multi-catégories par event** (table de liaison) avec une primaire pour l'affichage.
- Écrit : `05` (section Taxonomy : `categories`, `event_categories`, `user_category_preferences` ; suppression `events.category` et `user_profiles.preferred_categories` ; note rôle `interests`), `02` (champs profil/event + sous-section "Category taxonomy"), `06` (`GET /categories`, filtre `category`=slug, `preferred_category_slugs` au profil, catégories sur event detail), `07` (onboarding pick categories + interests), `09` **ADR-019**, `10` (Milestones 1 & 2 + "Later" hiérarchie/per-city).

### Étape 7 — Providers WhatsApp + email ✅
- **Décisions user** : WhatsApp = **Twilio**, email = **Brevo (FR/EU)**, **tous canaux au lancement** (vérif Meta/Twilio + templates sur chemin critique pré-lancement).
- Contraintes actées : opt-in côté NewHere (jamais dans WhatsApp), **OTP** avant envoi WhatsApp, **chaque notif proactive = template approuvé** (table `message_templates`), opt-out STOP/in-app.
- Écrit : `02` (Notifications > Providers + contraintes WhatsApp opt-in/template/OTP/opt-out), `04` (providers nommés), `05` (table `message_templates`), `03` (DPA + résidence EU providers), `09` **ADR-020**, `10` (Milestone 5 + section "Pre-launch critical path").

### Étape 8 — Migrations & ownership schéma ✅
- **Décisions user** : **Alembic possède `public`** (FastAPI code-first SQLAlchemy) ; Supabase possède `auth`/`storage` ; FastAPI = seul client DB, connexion directe (rôle dédié, pooler), pas PostgREST ; **pas de RLS au MVP** (RBAC + isolation `city_id` en code).
- Écrit : `04` (section Schema ownership and migrations), `05` (note Principles), `03` (sécurité : seul client DB, pas de RLS), `09` **ADR-021**, `10` (Milestone 0 Alembic + deploy `alembic upgrade`).

## 5. Passe finale des ripples ✅ FAITE (2026-06-09)
- `06` ✅ : règle dure API « tout read/write city-scoped filtre par `city_id` » ajoutée aux API principles.
- `00` ✅ : « chaque ville = tenant, isolation par `city_id` » ajouté aux principes stratégiques.
- `08-acceptance-tests` ✅ : refondu — sections ajoutées/mises à jour : Access gate (abonnement), Tenancy, Profile (catégories/langues/locale), Internationalization, Events & occurrences, Capacity & check-in, Scraping (dédup + discards loggés), Payments (2 plans + promo + remise), Public/anonyme (iframe, register nom+email, sold-out), Post-event matching & moderation, Privacy/GDPR, Ratings, Offer broadcast.

## 6. Méthode de travail (à reproduire)
1. Un trou à la fois. Présenter une proposition concrète + marquer les **vrais points de décision**.
2. Poser les décisions via questions (le user aime peu de questions, bien ciblées, pas over-engineered).
3. Écrire dans le brain : data model + ADR systématiquement, + specs/API/UX/vision/backlog selon l'impact.
4. Récapituler les fichiers touchés + noter les ripples non propagés.

## 7. Prochaine étape (au redémarrage)
- Trous prioritaires #1–#8 **terminés** (ADR-013→021). Phase v0.3 **terminée** (ADR-016 révisé, 017 amendé, ADR-022→032). Audit cohérence **passé**. Passe finale ripples **faite**. `CLAUDE.md` racine **écrit**.
- **Le brain est complet, cohérent et indexé.** Prochaine phase logique = **démarrer les dev** (Milestone 0 du `10-backlog` : scaffold repo, FastAPI, Alembic, frontend RR7+Tailwind+shadcn/ui, Docker Compose), en suivant CLAUDE.md. Mettre à jour la section "Commands" du CLAUDE.md une fois scaffoldé.

### Ajouts transverses (2026-06-09, après CLAUDE.md) — ADR-033→036 + ADR-014 enrichi
- **Secrets** (ADR-033) : local `.env` gitignoré + `.env.example` ; staging/prod **Ansible Vault** injecté au deploy ; jamais commité. (`03/10/CLAUDE.md`)
- **Versioning API** (ADR-034) : **par header** (`X-API-Version`/Accept), URLs non versionnées, v1 au MVP. (`06/CLAUDE.md`)
- **Gestion d'erreur** (ADR-035) : API = **RFC 9457 Problem Details** + `code` stable, pas de fuite ; front = error boundary + handling problem+json + Sentry. (`03/06/10/CLAUDE.md`)
- **Scraping / ingestion** (ADR-036, **élargi**) : **abstraction d'ingestion agnostique au type de source** — contrat normalisé unique, adapters par type (`scraper` now, `ics`/`api`/`manual` later), **registre `sources` en DB** (config-driven, pilotable BO), pipeline aval générique. Table `sources` + `scraped_events.source_id`, endpoint `/internal/scraped-events` valide le contrat, `/admin/sources` CRUD. (`02/04/05/06/08/10/CLAUDE.md`)
- **Permissions** (ADR-014 enrichi) : RBAC/ABAC custom léger FastAPI, **deny-by-default**, **`filter_by_city` obligatoire**, testé API ; RLS = 2ᵉ barrière plus tard (Casbin/Oso = options futures). (`03/06/CLAUDE.md`)

### Revue "zones d'ombre" (2026-06-09) — tranchées et écrites
- **Admin BO + dashboard partenaire = même app React, role-gated + lazy loading** (ADR-037 ; `02/04/10/CLAUDE.md`).
- **Analytics** : abstraction générique `track(event,props)`, Mixpanel plus tard (ADR-038 ; `03/04/10/CLAUDE.md`).
- **Opt-ins notifs fusionnés** → `notification_preferences` seule source (suppr. sur `user_profiles` ; `05/CLAUDE.md`).
- **Idempotence inscription** : unique par occurrence (compte) + par email (anonyme) (`05/02/06/08`).
- **Images multiples** : table générique `images`, suppression des `image_url` singuliers (`05/02`).
- **Cumul promo + remise abonné** : OUI ça cumule (correction ADR-025 ; `02/08`).
- **Récurrence** : édition def → toutes occurrences ; annulation d'une occurrence → liste de remboursement loggée `admin_audit_logs` (ADR-031 ; `02/08/10`).
- **Anonyme matching** : opt-in par **checkbox** à l'inscription (`match_opt_in` sur registrations/tickets → `is_matchable`) (ADR-024 ; `05/02/06/08/10`).
- **UTC partout**, affichage en tz ville (`05/04/CLAUDE.md`). **Workers = services FastAPI** (n8n = orchestration/scheduling) (`04/CLAUDE.md`). **Pas de vérif email** ni **full-text search** au MVP (notés `02`/backlog Later).
- **Renvoyé à `question-to-newhere.md`** (créé, racine) : (1) flux revenus events payants partenaires, (2) notif match anonyme (canal/langue/consentement), (3) liaison anonyme→compte, (4) cold-start reco.

**ADR log : 001→038.** `question-to-newhere.md` = questions produit/business ouvertes.
- Points flous secondaires non traités (section 3) à arbitrer plus tard si besoin : double source opt-ins (`user_profiles` vs `notification_preferences`), images event pluriel/singulier, recherche plein-texte `q`, reco (embedding/reranker/cold-start), admin app séparée?, idempotence inscription unique(event_id,user_id), instrumentation métriques, versioning API `/v1` + format d'erreur.
- Phrase de reprise suggérée : « Reprends conversation-plan.md, passe finale des ripples + CLAUDE.md ».

## 8. Besoins v0.3 (diagramme `mvp-v0.3.excalidraw`, recensé 2026-06-09)

**Stack** : le user confirme que **le brain fait foi** ; le bloc « Stack MVP » du diagramme (Next.js/Vercel, logique en API routes, Supabase/RLS, FastAPI réduit aux embeddings) est un artefact de référence **non retenu**. ADR-001/002/003/021 inchangés.

**Décisions actées par le user (à écrire) :**
- **#1 Plan semestriel** ✅ décidé : ajouter un plan **6 mois remisé (~20%)** à côté du mensuel. Toujours hard paywall, pas d'essai. → révise ADR-016.
- **#2 Multilingue** : UI fr/en/es ; contenu partenaire **traduit via couche LLM** ; user choisit sa langue d'affichage ; contenus récupérés affichés selon cette langue ; **tout push (mail/WhatsApp) dans la langue de l'user**.
- **#3 Matching post-event** (remplace les demandes d'ami) : après chaque event, l'user reçoit la **liste des présents** (sauf ceux ayant coché privacy) ; il sélectionne x users + **type de lien** (amitié/pro/romantique) ; **si match réciproque → WhatsApp + mail**. Les **users anonymes** (inscrits sans compte) entrent aussi dans le listing (nom/prénom affichés) → il leur faut un **accès "match-only" via token spécial** (guard à faire).
- **#4 Codes promo (BO)** : un partenaire ou NewHere peut créer (a) un code promo pour le **register d'un compte user**, (b) un code promo pour le **paiement d'un event** (utilisable par un **anonyme**). Discount + nb d'utilisations.
- **#5 Check-in présence** : QR code à flasher à l'event = « je suis présent » ; l'**admin de l'event** peut aussi marquer la présence **à la main** (notamment pour les acheteurs de ticket anonymes). Alimente la liste des présents du #3.
- **#6 Broadcast offre (BO)** : l'admin NewHere sélectionne une offre + des users (tous ou checkbox) → envoie l'offre avec un texte **traduit via LLM** dans la langue de préférence de chaque user (dépend de #2).
- **#7 Rating offre** (optionnel) après utilisation. (Déjà partiellement dans `offer_redemptions.rating/comment` — à formaliser dans le flow.)
- **#8 Rating event** (optionnel) après réception du message WhatsApp invitant à sélectionner ses matchs. (Nouveau — pas de champ rating sur l'inscription event aujourd'hui.)

**Additions "flou → tranché" notées (à acter sans conflit)** : modèles ML BGE-M3 / BGE-reranker-base / Mistral Small / Crawl4AI+Playwright / Redis ; monitoring Sentry+Grafana ; dédup event par similarité ; **WordPress** = site public (sortie de billetweb.fr) ; métadonnées Qdrant.

**Ordre de traitement convenu** : #1 → #2 → #5 → #3 → #4 → #6 → #7/#8. (Puis revenir à la passe finale ripples + CLAUDE.md.)

**Avancement v0.3 :**
- #1 ✅ écrit (ADR-016 révisé mensuel+semestriel ; `02/05/07/09/10`).
- #2 ✅ écrit (**ADR-022** ; `users.locale`, `source_locale` sur events/offers/partners, table `content_translations`, worker LLM ; `00/02/04/05/09/10`). Sous-point ouvert noté : « langues parlées » comme critère de matching (à traiter avec #3).
- #5 ✅ écrit (**ADR-023** ; `events.checkin_code`, présence sur `event_registrations` + `event_tickets`, `event_tickets.holder_name`, endpoints check-in QR + admin manuel ; `02/05/06/09/10`). Présents = check-inés uniquement → alimente #3.
- #3 ✅ écrit (**ADR-024** ; remplace `friendships`/friend-requests par `event_participants` + `match_intents` + `matches` + `match_access_tokens` ; match=réciproque tout type ; anonymes via magic-link match-only hors gate ; notif WhatsApp+mail localisée ; ripple ADR-015 maj ; `02/05/06/07/09/10`).
- #4 ✅ écrit (**ADR-025** ; `promo_codes` + `promo_code_redemptions` hybride NewHere+coupon Stripe ; kinds account_signup/event_payment ; remise %/montant ; checkout sub/event/public acceptent `promo_code` ; `02/05/06/09/10`).
- #6 ✅ écrit (**ADR-026** ; `offer_broadcasts` ; email texte libre traduit + WhatsApp templaté ; audience tous/sous-ensemble/filtres ; `02/05/06/09/10`).
- #7+#8 ✅ écrits (**ADR-027** ; rating offre sur `offer_redemptions` (existant, formalisé), rating event 1-5 sur `event_participants` après prompt post-event, anonymes inclus ; `02/05/06/09/10`).

**→ Tous les besoins v0.3 décidés (#1-#8) sont écrits (ADR-016 révisé, ADR-022→027).**

**Restes v0.3 :**
- (a) Additions "flou→tranché" : **✅ écrites** (ADR-028 : BGE-M3, BGE-reranker-base, Mistral Small, Crawl4AI+Playwright, Sentry client-side ; **Redis retiré** ; Grafana différé). **Dédup ✅ écrite** (ADR-029 : similarité embedding + pré-filtre ville/date, admin-confirmée, discards loggés job_logs/admin_audit_logs, jamais hard-delete ; `02/05/09/10`). **Payload Qdrant ✅ écrit** (`02` event collection : event_id, city_id filtre tenant, category_slugs, tags, dates, prix, langues, geo, source ; `remote` écarté). **WordPress ✅ écrit** (ADR-017 amendé : site public = WordPress, intégration **iframe seul** rendu par NewHere, **public events-only**, sortie billetweb ; public O&S + affiliation + rendu WP natif SEO → "Later" ; `02/09/10`). → **Les 3 sujets "on voit ensemble" sont clos.**
- (b) **« Langues parlées »** : ✅ écrit (**ADR-030** ; choix user = **A reco User↔Event** uniquement, pas social ; `user_profiles.spoken_languages` + `events.languages` ; boost/filtre reco ; `02/05/09/10`).
- (c) **Events récurrents** : ✅ écrit (**ADR-031** ; modèle unifié **event = définition + `event_occurrences`**, tout event a ≥1 occurrence, non-récurrent = 1 auto ; présets hebdo/mensuel ; horizon borné + job de prolongation ; **inscriptions/capacité/check-in/participants/matchs repointés vers `occurrence_id`** ; traductions restent sur l'event ; endpoints `/occurrences/{id}/...` ; ADR-018/023/024 annotés ; `02/05/06/07/09/10`).

**→ TOUT le v0.3 est écrit (ADR-016 révisé + 017 amendé + ADR-022→031).** Reste uniquement le hors-v0.3 ci-dessous (§5 + §7).

**Audit de cohérence (2026-06-09, fin de session)** : ✅ numérotation ADR 001→031 contiguë ; `event_id`→`occurrence_id` repointé partout ; chemins API `/occurrences/...` cohérents ; events table nettoyée. Corrigé : 2 réfs périmées dans ADR-023/025 (events.checkin_code/`/events/{id}/...` → occurrence) ; 2 trous schéma comblés (**inscription gratuite anonyme** : `event_registrations.user_id` nullable + `holder_name`/`email` ; **email invité** : `event_orders.email`) ; persona anonyme `01` passé de "Future" à "MVP". **Seul `08-acceptance-tests.md` n'a PAS été mis à jour** → c'est précisément la passe finale ripples ci-dessous.
