# NewHere

App d'abonnement pour découvrir des événements locaux, rencontrer du monde et profiter d'offres partenaires.
Monorepo : **backend/** (FastAPI), **frontend/** (React Router v7 SPA), **infra/** (docker-compose).

> Spec & règles : `CLAUDE.md` + `project-brain/`. Parcours de test détaillés : `EXPLORATION.md`.

## Prérequis
- Docker + docker compose
- Python ≥ 3.12 + [`uv`](https://docs.astral.sh/uv/)
- Node ≥ 20 (via `nvm`). ⚠️ le shell charge Node 12 par défaut → utiliser `make front` (qui fait `nvm use 20`).

## Démarrage rapide
```bash
# 1. Config (par service)
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env

# 2. Services Docker (postgres + mailpit + gotrue + minio + qdrant)
make up-full

# 3. Backend : venv + deps (1re fois), migrations, seed
cd backend && uv venv && uv pip install -e ".[dev]" && cd ..
make migrate && make seed
# Le bucket MinIO (+ policy de lecture publique) est créé automatiquement au démarrage du backend
# quand STORAGE_MODE=real (lifespan). `make storage-init` reste dispo pour le forcer à la main.

# 4. Frontend : install des deps (1re fois seulement)
make front-install

# 5. Lancer — UN service par terminal :

#   ── Terminal 1 : API (FastAPI) sur :8000
cd backend && .venv/bin/uvicorn app.main:app --reload

#   ── Terminal 2 : SPA (React Router) sur :5273
make front           # fait `nvm use 20` + `pnpm dev` (le shell charge Node 12 par défaut)

# 6. (optionnel) indexer les events pour la reco (embeddings stub par défaut)
curl -XPOST localhost:8000/internal/embeddings/run -H 'X-Internal-Key: dev-internal-key'
```
> Reco en **stub** par défaut (le pipeline marche, la *pertinence* reste faible). Pour la reco
> **réelle** (BGE-M3 + reranker), voir [Reco réelle (ML)](#reco-réelle-ml-adr-052) ci-dessous.

## Services & UIs

| Service | URL | Infos |
|---|---|---|
| Frontend (SPA) | http://localhost:5273 | |
| API | http://localhost:8000 | docs interactives : http://localhost:8000/docs |
| **Mailpit** (emails) | http://localhost:8025 | tous les emails du dev (notifs + GoTrue) |
| **MinIO** (stockage) | http://localhost:9001 | console — login `minioadmin` / `minioadmin` (API :9000) |
| GoTrue (auth) | http://localhost:9999 | `/health` |
| Qdrant (vecteurs) | http://localhost:6333/dashboard | |
| PostgreSQL | localhost:5432 | `newhere` / `newhere`, db `newhere` |

### Inspecter la base (DBeaver / pgAdmin)

Postgres est exposé sur l'hôte, donc un client GUI peut s'y connecter pour naviguer les tables,
explorer les données et afficher un **diagramme ER**. Connexion :

| Champ | Valeur |
|---|---|
| Host / Port | `localhost` / `5432` |
| Database | `newhere` |
| Username / Password | `newhere` / `newhere` |

- **Piège SCRAM** : renseigne bien le **mot de passe** (`newhere`) et coche *Save password* — un champ
  vide donne l'erreur `The server requested SCRAM-based authentication, but no password was provided`.
- **Schémas** : `public` = tables métier (possédées par Alembic) ; `auth` = GoTrue (comptes/sessions).
  La base `newhere_test` sert aux tests — à ignorer.
- **Diagramme ER** : DBeaver → clic droit sur le schéma `public` → **View Diagram** (tables
  déplaçables, FK suivables, double-clic pour voir les données). pgAdmin → *ERD Tool*.
- Source de vérité **textuelle** du modèle : `project-brain/project-brain/05-data-model.md` (le
  diagramme n'est qu'une vue de la base réelle).

## Comptes & helpers dev
- **Se connecter** : créer un compte sur http://localhost:5273/register (GoTrue, auto-confirmé en dev).
- **Devenir admin / partenaire** (après s'être connecté une fois) :
  ```bash
  make dev-admin   EMAIL=ton-email@example.com   # → super_admin
  make dev-partner EMAIL=ton-email@example.com   # → partner_admin (org + partner Montpellier)
  ```
- Comptes seedés (`make seed`) `user@/admin@/partner@newhere.io` : pour le **chemin stub** `POST /dev/login {email}` (tests offline), pas pour le login GoTrue.

## Modes (dans `backend/.env`)
- `INTEGRATIONS_MODE=stub` (défaut) : tout en stub. Overrides par domaine : `AUTH_MODE=real` (GoTrue), `STORAGE_MODE=real` (MinIO).
- `NOTIFICATION_TRANSPORT=dev_email` (défaut de l'exemple) : tout message sortant → email dans Mailpit (templates MJML).
- **Logs** (ADR-043) : `LOG_FORMAT=console` (dev, lisible/coloré) | `json` (prod, exportable Loki/ELK/Datadog) ; `LOG_LEVEL=DEBUG` en dev ; `LOG_SQL=true` pour les requêtes SQL. Chaque requête a un `X-Request-ID` (corrélation).

## Reco réelle (ML, ADR-052)
La reco tourne en **stub** par défaut (le pipeline est branché, la *pertinence* est faible). Pour la
reco **réelle**, les embeddings (BGE-M3, dim 1024) et le reranker (BGE-reranker-base) sont servis par
deux conteneurs **HuggingFace TEI** (CPU) — **lourds et opt-in**, donc une cible Docker séparée (pas
dans `up-full`) :
```bash
make up-ml                 # démarre tei-embeddings (:8085) + tei-reranker (:8086)
# ⚠️ ~80 s de warm-up au 1er lancement (download du modèle + chargement). Vérifier :
curl -sf localhost:8085/health && curl -sf localhost:8086/health   # 200 quand prêt
```
Puis dans `backend/.env` : **`ML_MODE=real`** (active BGE/reranker/Mistral *uniquement* — paiements
et notifs restent stub), et redémarrer le backend. La dimension passe de 384 (stub) à 1024 → **recréer
la collection Qdrant** avant de ré-indexer :
```bash
curl -X DELETE localhost:6333/collections/events                      # repart de zéro (index dérivé, ADR-006)
curl -XPOST localhost:8000/internal/embeddings/run -H 'X-Internal-Key: dev-internal-key'
# GET /recommendations/events utilise alors BGE-M3 + reranker réels
```
> **Mistral** (LLM : structuration/traduction/explication, jamais le ranking seul — ADR-028) reste
> stub tant que `MISTRAL_API_KEY` n'est pas renseigné ; sans impact sur la reco. `make down` arrête tout.

## Tests & qualité
```bash
make backend-test     # pytest (tout le backend)
make stories          # pytest -m story (user stories d'intégration API, ADR-042)
make backend-lint     # ruff + ruff format --check + mypy
make frontend-test    # vitest (Node 20)
make ci               # tout + secret-scan
```

**1 feature = 1 story testée** : ajoute un test `@pytest.mark.story` dans `backend/tests/stories/`
(`test_story_<role>_<but>`, la user story en docstring), ancré sur un critère de
`project-brain/project-brain/08-acceptance-tests.md`. Helpers : `signup()`, `actor()`,
`published_occurrence` (voir `backend/tests/conftest.py`).

## Tâches planifiées (déploiement)
Les déclencheurs « cron » pingent des endpoints internes (`X-Internal-Key`) ; la logique reste dans
FastAPI (ADR-004). À brancher au déploiement (cron système ou **systemd timer** via Ansible) —
**ne tournent pas en dev** :
- **Prompt post-event « tu peux matcher »** (ADR-050), 1×/jour :
  `curl -fsS -XPOST localhost:8000/internal/match-prompts/run -H 'X-Internal-Key: <clé>'`
  (prompte les occurrences finies depuis ≥ `MATCH_PROMPT_DELAY_HOURS`, idempotent).
- **Digest de recommandations** (ADR-051), 1×/semaine :
  `curl -fsS -XPOST localhost:8000/internal/recommendations/send -H 'X-Internal-Key: <clé>'`
  (top event recommandé par user éligible ; anti-spam `RECOMMENDATION_MIN_INTERVAL_DAYS`).
- **Extension de l'horizon des occurrences récurrentes** (ADR-031), 1×/semaine :
  `curl -fsS -XPOST localhost:8000/internal/occurrences/extend-horizon -H 'X-Internal-Key: <clé>'`
  (recrée les dates futures manquantes jusqu'à `OCCURRENCE_HORIZON_DAYS`, idempotent).
- Envoi des notifications en attente : `/internal/notifications/send-pending`. Embeddings reco : `/internal/embeddings/run`.

## Déploiement — test sur VM locale (ADR-056)
> **Doc complète** : [`infra/DEPLOY.md`](infra/DEPLOY.md) — architecture, cycle de vie des secrets,
> et **checklist de mise en prod** (sécurité). Résumé ci-dessous.

Le back est conteneurisé (`backend/Dockerfile`) et déployé par **Ansible** sur un hôte Docker.
La stack `infra/compose.prod.yml` tourne en **mode stub** (valide le pipeline avant le réel).
Test bout-en-bout sur une **VM Multipass** locale (KVM, gratuit) :
```bash
# 1. Outils : multipass (sudo) + ansible (déjà via pip)
sudo snap install multipass

# 2. Créer la VM + lui donner accès SSH (clé dédiée)
multipass launch 22.04 --name newhere --cpus 2 --memory 4G --disk 20G
multipass info newhere | grep IPv4            # → mettre l'IP dans infra/inventory/local.ini
ssh-keygen -t ed25519 -f ~/.ssh/id_newhere_vm -N ""
multipass exec newhere -- bash -c "mkdir -p ~/.ssh; echo '$(cat ~/.ssh/id_newhere_vm.pub)' >> ~/.ssh/authorized_keys"

# 3. Provisionner + déployer
cd infra
ansible-playbook playbooks/bootstrap.yml      # installe Docker sur la VM (idempotent)
ansible-playbook playbooks/deploy.yml \        # rsync + build + alembic + up + healthcheck
  --extra-vars "jwt_secret=$(openssl rand -hex 16) internal_api_key=$(openssl rand -hex 16)"

# 4. Vérifier (stack complète, routée par Traefik via sslip.io — D=<IP-VM>.sslip.io)
curl -H "Host: $D"       http://<IP-VM>/        # SPA (200, <title>NewHere</title>)
curl -H "Host: api.$D"   http://<IP-VM>/health  # backend {"status":"ok"}
curl -H "Host: auth.$D"  http://<IP-VM>/health  # GoTrue 200
# (depuis un navigateur : http://<IP-VM>.sslip.io — front, api.* , auth.* résolvent via sslip.io)
```
Stack déployée : **Traefik** (routage par sous-domaine : `D`→front, `api.`→back, `auth.`→GoTrue,
`s3.`→MinIO, `mail.`→Mailpit) + **GoTrue/MinIO réels** + back (paiements/notifs/ML en stub). Parcours
auth validé (signup GoTrue → `/auth/sync` → `/me`). Traefik utilise le **file-provider** (pas le
docker-provider, incompatible avec Docker récent) — routes dans `infra/traefik-dynamic.yml`.
Secrets : `--extra-vars` en lab → **Ansible Vault** en staging/prod (ADR-033). **TLS** : off en local
(sslip.io) ; en prod = entrypoint `:443` + certresolver ACME Traefik sur un vrai domaine.
**Backups (M10)** : `ansible-playbook playbooks/backup.yml` (dump Postgres + tar MinIO dans
`/opt/newhere/backups`, rétention 7j ; Qdrant rebuildable donc skippé) ; `playbooks/restore.yml` =
**drill non destructif** (restaure le dernier dump dans une DB scratch + vérifie). À planifier en
**cron/systemd timer** quotidien (+ copie off-site rclone/S3 pour le vrai DR).
**À venir** : make-real (SMTP/Stripe/Twilio), TLS prod, registry. Vrai VPS EU = même playbook, autre inventory.

## Aller plus loin
- `EXPLORATION.md` — scénarios pas-à-pas (user, partenaire, admin, check-in, invitations).
- `CLAUDE.md` + `project-brain/project-brain/` — invariants, ADRs, data model, contrats d'API.
- `NIGHT-REPORT.md` — état d'avancement + ce qui reste à brancher en réel (Stripe/Brevo/Twilio…).
