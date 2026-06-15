# GO-LIVE — Brancher le tooling « real »

Checklist pour passer les intégrations de `stub`/`dev` → `real` (production). Chaque provider est derrière un port avec une impl `stub` active et une impl `real` (parfois `TODO(real)` non câblée). Source : `NIGHT-REPORT.md` §« À brancher », `09-decisions.md`.

**Contrôle des modes** (`backend/app/core/config.py`) :
- `INTEGRATIONS_MODE=stub|real` — défaut global.
- Overrides par domaine (vides = héritent du global) : `AUTH_MODE`, `STORAGE_MODE`, `ML_MODE`, `PAYMENT_MODE`.
- `NOTIFICATION_TRANSPORT=stub|dev_email|real` — indépendant.
- Permet le mixte (ex. auth+storage réels, ML+paiement stub). Activer domaine par domaine.

Légende statut : ✅ impl `real` prête (config seulement) · 🟡 partiel · 🔴 `TODO(real)` à coder.

---

## 0. Prérequis transverses (à lancer EN PREMIER — lead-time long)

- [ ] **Domaine + DNS** : domaine prod, sous-domaines (api, app, auth, storage), enregistrements A/AAAA.
- [ ] **Emails — SPF / DKIM / DMARC** sur le domaine d'envoi (requis par Brevo, sinon spam). À configurer tôt (propagation DNS).
- [ ] **WhatsApp Business / Twilio** : créer le compte Meta Business + WABA, soumettre les **templates de message approuvés** (ADR-020). ⚠️ Lead-time Meta de plusieurs jours — à démarrer dès maintenant.
- [ ] **Stripe** : compte prod activé (KYC entreprise), produits + Prices créés, **Tax Rates manuels** (TTC/inclusif, ADR-058).
- [ ] **Secrets → Ansible Vault** (ADR-033) : ne plus utiliser `.env` pour staging/prod ; injecter au déploiement. Régénérer tous les secrets dev.

---

## 1. Auth — GoTrue ✅ (impl prête, config + SMTP réel)

`app/providers/auth.py::GoTrueAuthProvider` (HS256), conteneur `auth` docker-compose, `POST /auth/sync`.

- [ ] `AUTH_MODE=real` (ou `INTEGRATIONS_MODE=real`).
- [ ] `GOTRUE_JWT_SECRET` **fort** (≥32 octets), partagé entre l'API et GoTrue. Ne pas garder `dev-only-change-me`.
- [ ] `GOTRUE_URL` = URL prod du service auth ; `GOTRUE_JWT_AUD` cohérent.
- [ ] **SMTP réel côté GoTrue** (Brevo) pour confirmation d'email / magic-link / recovery (en dev c'est routé vers Mailpit).
- [ ] OAuth / OTP providers si nécessaires (sinon email/password + magic-link).
- [ ] Désactiver / protéger `POST /dev/login` (stub-only, déjà inactif hors stub — vérifier).

---

## 2. Storage — MinIO / S3 ✅ (impl prête, config)

`app/providers/storage.py::MinioStorageProvider` (boto3), `POST /uploads/presign`.

- [ ] `STORAGE_MODE=real`.
- [ ] Bucket prod créé (`MINIO_BUCKET`) + policy public-read sur le préfixe public.
- [ ] `MINIO_ENDPOINT`, `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY`, `MINIO_PUBLIC_URL` prod (clés dédiées, pas `minioadmin`).
- [ ] (Option) Bascule S3/R2 — même provider boto3, changer l'endpoint + credentials.
- [ ] `NEWHERE_BRAND_LOGO_URL` pointant sur l'asset hébergé (utilisé dans les emails MJML).

---

## 3. Paiements — Stripe ✅ (impl réelle prête, credentials + webhook)

`app/providers/payments.py::StripePaymentProvider` (Checkout hébergé), `app/services/stripe_webhook.py`, `POST /webhooks/stripe`.

- [ ] `PAYMENT_MODE=real`.
- [ ] `STRIPE_SECRET_KEY` (clé live).
- [ ] `STRIPE_PRICE_MONTHLY` + `STRIPE_PRICE_SEMIANNUAL` (Price ids statiques des abonnements).
- [ ] `STRIPE_WEBHOOK_SECRET` (endpoint webhook prod créé dans Stripe → secret de signature).
- [ ] `STRIPE_TAX_RATE_ID` (Tax Rate manuel TTC, ADR-058) — pas Stripe Tax.
- [ ] Configurer l'endpoint webhook Stripe : `https://api.<domaine>/webhooks/stripe`, events `checkout.session.completed` + `customer.subscription.deleted` (annulation fin de période, ADR-059).
- [ ] Vérifier que `POST /dev/stripe/complete` est bien désactivé hors stub.
- [ ] Coupons promo : miroir Stripe des promo codes NewHere (ADR-025) — créer/mapper.
- [ ] **Reste à coder si besoin** : events de renouvellement (différé dans le handler), remboursements.
- [ ] Tester en mode Stripe **test** d'abord (cartes de test) avant les clés live.

---

## 4. Notifications — Brevo (email) + Twilio (WhatsApp) 🔴 `TODO(real)`

`app/providers/notifications.py::BrevoTwilioProvider` **lève `NotImplementedError`** (ligne ~112). Rendu email MJML déjà prêt (`app/services/email_render.py`, templates `app/templates/email/*.mjml`).

- [ ] **Coder `BrevoTwilioProvider.send()`** :
  - [ ] Email via **Brevo** (API transactionnelle) — réutiliser le HTML MJML déjà compilé.
  - [ ] WhatsApp via **Twilio** — **template approuvé** obligatoire pour les messages proactifs (ADR-020).
  - [ ] Push : router selon stratégie (web push / email fallback).
- [ ] `NOTIFICATION_TRANSPORT=real`.
- [ ] `BREVO_API_KEY` + sender vérifié (cf. SPF/DKIM/DMARC §0).
- [ ] Variables Twilio (à ajouter à la config — n'existent pas encore) : Account SID, Auth Token, numéro/sender WhatsApp, SIDs des templates approuvés.
- [ ] **OTP téléphone** : vérification du numéro avant tout envoi WhatsApp (opt-in enregistré sur `notification_preferences`, ADR-020).
- [ ] Localisation : chaque push localisé selon `users.locale` (fr/en/es, ADR-022) — vérifier la couverture des templates.
- [ ] Story d'intégration pour le transport réel (hard rule : `@pytest.mark.story`).

---

## 5. ML — Embeddings / Reranker / LLM 🟡 (impls prêtes, infra à provisionner)

- [ ] `ML_MODE=real`.
- [ ] **BGE-M3 embeddings** (`embeddings.py::BGEEmbeddingProvider`, dim 1024) : conteneur TEI à déployer (`make up-ml`), `EMBEDDINGS_URL` prod.
- [ ] **BGE-reranker-base** (`reranker.py::BGEReranker`) : conteneur TEI, `RERANKER_URL` prod (stub = identité aujourd'hui).
- [ ] **Mistral Small** (`llm.py::MistralProvider`) : `MISTRAL_API_KEY` (ou self-host vLLM/Ollama via `MISTRAL_BASE_URL`), `MISTRAL_MODEL`. Utilisé pour traduction `content_translations`, structuration scraping, explication reco.
- [ ] **Qdrant prod** : `QDRANT_URL` géré ; recréer la collection `events` via le worker (`POST /internal/embeddings/run`). Index dérivé/rebuildable (ADR-006).
- [ ] Ressources : TEI = lourd (GPU/CPU) — dimensionner le VPS en conséquence.

---

## 6. Ingestion / Scraping 🔴 `TODO(real)`

`app/providers/scraper.py` utilise `FixtureScraperAdapter` (lecture JSON).

- [ ] Remplacer par scraping réel **Crawl4AI / Playwright** + structuration LLM (Mistral).
- [ ] Adapters `ics` / `api` / `manual` se branchent via le registre `_ADAPTERS` (ADR-036).
- [ ] **n8n** : orchestration scraping + schedules/triggers (ADR-004) ; appeler les endpoints `/internal/*`.
- [ ] Dedup par embedding (pré-filtre ville+date → similarité, `DEDUP_SIMILARITY_THRESHOLD`, ADR-029).
- [ ] `INTERNAL_API_KEY` fort (header `X-Internal-Key`) partagé avec n8n/workers.
- [ ] CRUD `/admin/sources` si pas déjà exposé.

---

## 7. Jobs / workers (cron via n8n)

Endpoints internes prêts (`app/api/routes/internal.py`) — à planifier :
- [ ] `POST /internal/embeddings/run` — embeddings batch.
- [ ] `POST /internal/notifications/send-pending` — dispatch notifications en attente.
- [ ] `POST /internal/match-prompts/run` — matching post-event (ADR-024).
- [ ] `POST /internal/occurrences/extend-horizon` — roulement horizon récurrences.
- [ ] `POST /internal/recommendations/send` — digest hebdo.
- [ ] Sécuriser tous avec `INTERNAL_API_KEY` prod.

---

## 8. Observabilité 🟡

- [ ] **Sentry** : `SENTRY_DSN` côté front (client, ADR-028) + hook serveur (placeholder dans `main.py` / config — à initialiser `sentry_sdk.init()`).
- [ ] **Logs** : `LOG_FORMAT=json`, `LOG_LEVEL=INFO`, `LOG_SQL=false` en prod (export Loki/ELK/Datadog).
- [ ] **Analytics produit** `track()` (`app/core/analytics.py`) : aujourd'hui log only ; brancher Mixpanel (ADR-038) si activé pour le launch — sinon laisser stub.

---

## 9. Config app / réseau

- [ ] `ENVIRONMENT=production`.
- [ ] `APP_URL` = URL SPA prod (CTAs emails).
- [ ] `CORS_ORIGINS` = origines prod uniquement.
- [ ] `ACTIVE_CITY_SLUG` / ville active (tenant unique au launch, masquée UI, ADR-013/057).
- [ ] Timezone ville (`cities.timezone`) — affichage UI (timestamps stockés UTC).

---

## 10. Déploiement / sécurité

- [ ] Secrets dans **Ansible Vault** (ADR-033), injectés au deploy ; jamais commités.
- [ ] Régénérer : `JWT_SECRET` (≥32 o), `GOTRUE_JWT_SECRET`, `INTERNAL_API_KEY`, clés MinIO.
- [ ] `alembic upgrade head` au déploiement (ADR-021).
- [ ] CI GitHub Actions (`.github/workflows/ci.yml`) : relire avant 1er push (services postgres, gitleaks, drift OpenAPI ADR-060).
- [ ] TLS/HTTPS (reverse proxy) sur tous les sous-domaines.
- [ ] Backups Postgres (source de vérité) — cf. `03-non-functional.md`.

---

## Récapitulatif par effort

| Intégration | Statut | Reste à faire |
|---|---|---|
| Auth (GoTrue) | ✅ | Config + SMTP réel + secret fort |
| Storage (MinIO/S3) | ✅ | Config + bucket prod |
| Paiements (Stripe) | ✅ | Credentials + webhook + tax rate (option: renouvellements/refunds) |
| **Notifications (Brevo/Twilio)** | 🔴 | **Coder `BrevoTwilioProvider`** + templates WhatsApp approuvés + OTP |
| ML (BGE/Mistral/Qdrant) | 🟡 | Provisionner TEI + Qdrant + clés Mistral |
| **Scraping/Ingestion** | 🔴 | **Coder scrapers réels** + n8n |
| Workers/cron | ✅ | Planifier via n8n |
| Sentry | 🟡 | Init serveur + DSN front |
| Analytics (Mixpanel) | 🟡 | Brancher SDK (si activé au launch) |

**Chemin critique (lead-time externe)** : WhatsApp/Meta templates → Stripe KYC → DNS SPF/DKIM/DMARC. À lancer en premier.
