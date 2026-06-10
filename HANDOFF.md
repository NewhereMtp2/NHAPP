# HANDOFF — reprise & run autonome (nuit)

État au 2026-06-10 (soir). Ce fichier est le point d'entrée pour reprendre. Source de vérité = le
brain (`project-brain/project-brain/*.md`) + `CLAUDE.md` (règles dures). Avancement détaillé :
`NIGHT-REPORT.md` (section « Post-sprint ») et `10-backlog.md` (« Build status »).

## 0. Reset à zéro (clean tokens/données)
```bash
make reset      # wipe volumes (Postgres+GoTrue users/tokens, MinIO, Qdrant) → recrée + migre + seed + bucket
# puis lancer la stack applicative :
cd backend && .venv/bin/uvicorn app.main:app --reload   # API :8000
make front                                              # SPA :5273
```
Après reset : aucun compte/token. Crée un compte sur http://localhost:5273/register, puis
`make dev-admin EMAIL=...` / `make dev-partner EMAIL=...` au besoin. `make ci` doit être vert.

## 1. Où on en est (résumé)
Vertical slice complète en stub/self-hosted. Déjà fait : auth GoTrue + RBAC + tenancy ; events +
occurrences + capacité ; gate abonnement + Stripe-stub + iframe public ; reco + notifications +
ingestion ; **check-in (QR + manuel)** ; **portail partenaire + onboarding par invitation** ;
**logs structurés structlog + request_id** ; **TanStack Query** (cache état serveur, `/app` +
check-in migrés) ; **erreurs typées** (catalogue de codes + mapping FR). ADRs : **001 → 045**.

## 2. Règles à respecter pendant le run autonome (NON négociables)
- **1 feature = 1 story testée** : `@pytest.mark.story` dans `backend/tests/stories/`
  (`test_story_<role>_<but>`, user story en docstring), ancrée sur `08-acceptance-tests.md`. `make stories` vert.
- **Décision non triviale = un ADR** dans `09-decisions.md`, propagé au data-model/specs/API/UX. Pas
  de nouvelle lib/provider/pattern sans ADR.
- **Erreurs** : codes spécifiques via `app/core/errors.py` (`problem("code")`) + message FR dans
  `frontend/src/lib/errors.ts` (ADR-045).
- **Logs** : `logger.info("event", extra={"extra_fields": {...}})` aux mutations (ADR-043).
- **Front data** : nouveaux appels via hooks TanStack Query (`src/lib/queries.ts`), invalidation après mutation (ADR-044).
- **Migrations** : modèles SQLAlchemy → `alembic revision --autogenerate` → `make migrate`. Alembic possède le schéma `public`.
- **Mode stub uniquement** : jamais d'appel réel externe (Stripe/Brevo/Twilio/LLM). Secrets jamais commités.
- **Commit à chaque incrément** avec `make ci` vert (secret-scan + backend lint/tests + front). **Pas de `git push`** (pas de remote).
- **Sync du brain** à chaque changement (ADR, data-model, 06 API, 10 backlog build-status, CLAUDE plage ADR).
- Dates en absolu. À tout blocage → noter dans `NIGHT-REPORT.md` (section « Blocages ») et continuer sur la suite.

## 3. Objectif de la nuit : Milestone 7 — Offres partenaires
Greenfield (aucun modèle `offer` encore). Spec : `02-functional-specs.md` (offres), data-model
`05-data-model.md` §« Offers and partners » (`offers`, `offer_redemptions`, `offer_broadcasts`),
broadcast = **ADR-026**. Découpage suggéré (1 story chacun) :
1. **Modèle + migration** `offers` (city_id, partner_id, title, description, offer_type, dates, statut…) + `offer_redemptions`.
2. **CRUD partenaire** : créer/éditer/publier une offre pour ses partenaires (réutiliser le pattern ownership de `events`/`_check_partner`).
3. **Listing membre** : `GET /offers` (city-scopé, publiées) + UI `/app` (onglet/section Offres) via hook Query.
4. **Redemption** : `POST /offers/{id}/redeem` (idempotent, log `offer_redeemed`, métriques d'usage).
5. **UI partenaire** : gestion des offres dans `/partner` (+ compteur d'usages).
6. **Broadcast back-office** (ADR-026) : `offer_broadcasts` + envoi via la couche notifications (transport dev_email → Mailpit), audience filtrée, localisé. Story dédiée.
Chaque étape : ADR si décision, codes d'erreur typés, logs, story, commit vert, brain à jour.

## 4. Ensuite (ordre suggéré, si M7 fini)
- **Désinscription / « Mes inscriptions »** côté user (l'endpoint `cancel-registration` existe ; UI à faire).
- **Migrer les surfaces front restantes vers TanStack Query** (partner, admin, public-event, partner-accept, checkin-scan) — cf. 10-backlog.
- **Matching post-event (M8)** : `event_participants` au check-in, listes de match typées, réciprocité, magic-link anonyme.
- **Upload d'images** (endpoint presign existe) : UI d'attache d'images events/offres.
- **Stripe réel** : nécessite des credentials → laisser en stub, préparer le branchement (`TODO(real)`), NE PAS appeler le vrai Stripe.

## 5. Vérif / commandes
`make reset` · `make up-full` · `make migrate seed storage-init` · `make ci` · `make stories` ·
`make backend-test` · `make backend-lint` · `make frontend-test` · `make front`.
URLs : SPA :5273, API :8000 (`/docs`), Mailpit :8025, MinIO console :9001, GoTrue :9999, Qdrant :6333. Voir `README.md`.
