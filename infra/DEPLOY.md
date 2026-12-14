# NewHere — Déploiement (Ansible + Docker Compose)

Réf. ADR-010 (local→staging→prod), ADR-011 (Ansible), ADR-033 (secrets/Vault), ADR-039
(GoTrue/MinIO self-hosted), ADR-056 (conteneurisation + pipeline de déploiement).

> **État actuel** : stack complète **validée sur une VM Multipass locale** en mode *stub-first*
> (auth GoTrue + storage MinIO réels ; notifications / ML en stub). **TLS Let's Encrypt branché**
> (toggle `enable_tls`, voir « Staging réel ») et **Stripe test réel** câblé (toggle `payment_mode`).
> **Ansible Vault scaffoldé** (templates `secrets/{prod,staging}.vault.example.yml`, inventaires
> `inventory/{production,staging}.ini`, runbook §5) — le fichier chiffré reste à créer par l'opérateur.
> Copie off-site des backups **documentée mais pas encore branchée** — voir la checklist prod.

---

## 1. Philosophie

- **Un seul VPS**, tous les services en **conteneurs** Docker, orchestrés par `docker compose`.
- **Ansible** provisionne l'hôte (Docker) et déploie (rsync du code → build → migrations → up).
  *Créer* la VM ≠ *configurer* la VM : Multipass/Terraform créent, Ansible configure (ADR-056).
- **Build-on-host** au MVP (pas de registry) : Ansible synchronise le code et `docker compose build`
  sur l'hôte. Un registry (push/pull) viendra pour le zéro-downtime.
- **Stub-first** : le 1er déploiement valide le *pipeline* (provisioning → migration → boot → santé)
  sans aucune dépendance externe (pas de clés Stripe/Brevo/Twilio nécessaires).

---

## 2. Architecture générale

```
  Poste de contrôle (dev / CI)                         Hôte cible (VPS ou VM Multipass)
 ┌───────────────────────────┐                        ┌─────────────────────────────────────────────┐
 │ ansible-playbook           │   SSH (clé privée)     │  Docker Engine                                │
 │  - bootstrap.yml           │ ─────────────────────► │                                               │
 │  - deploy.yml              │   rsync du code        │  ┌─────────── réseau docker "newhere-prod" ──┐ │
 │  - backup.yml / restore.yml│                        │  │                                           │ │
 │ inventory/ + ansible.cfg   │                        │  │   Traefik  (:80 / :443)  ◄── file-provider│ │
 │ clé SSH ~/.ssh/id_newhere_vm│                       │  │     │  routage par Host (sous-domaines)   │ │
 └───────────────────────────┘                        │  │     ├── DOMAIN        → frontend (nginx)  │ │
                                                       │  │     ├── api.DOMAIN    → backend  :8000    │ │
   Navigateur ──HTTP(S)──► Traefik ─┐                  │  │     ├── auth.DOMAIN   → gotrue   :9999    │ │
                                    │                  │  │     ├── s3.DOMAIN     → minio    :9000    │ │
                                    ▼                  │  │     └── mail.DOMAIN   → mailpit  :8025    │ │
                            (sous-domaines)            │  │                                           │ │
                                                       │  │   backend ──► postgres / qdrant / minio   │ │
                                                       │  │   gotrue  ──► postgres (schéma `auth`)    │ │
                                                       │  └───────────────────────────────────────────┘ │
                                                       │  Volumes : pgdata · qdrantdata · miniodata     │
                                                       │  /opt/newhere/  (code rsync + infra/.env 0600) │
                                                       │  /opt/newhere/backups/  (dumps)                │
                                                       └─────────────────────────────────────────────┘
```

**Routage** : Traefik utilise le **file-provider** (`infra/traefik-dynamic.yml`, rendu par Ansible),
**pas le docker-provider** — ce dernier est incompatible avec Docker ≥ 28 (il négocie l'API en 1.24,
refusée). Avantage bonus : **pas de `docker.sock` monté** dans Traefik (plus sûr). Les services sont
résolus par leur **nom DNS Docker** (`backend`, `frontend`, `auth`…) sur le réseau du compose.

**Pourquoi des sous-domaines** : les routes API (`/admin`, `/partner`, `/match`, `/public/*`) entrent
en collision avec des routes du SPA → impossible de séparer front/back par préfixe sur un même host.
D'où `api.`/`auth.` etc. En local : `DOMAIN=<ip-vm>.sslip.io` (sslip.io résout `*.<ip>.sslip.io` → ip).

---

## 3. Arborescence `infra/`

```
infra/
  ansible.cfg                     # inventory, remote_user, clé SSH, host_key_checking off
  inventory/
    local.ini                     # la VM (ansible_host=<ip>) — MAJ après chaque multipass launch
    production.ini                # le VPS prod (ansible_host=<ip>) — à renseigner au provisioning
  secrets/
    prod.vault.example.yml        # template (committé) des clés du Vault prod
    prod.vault.yml                # Vault CHIFFRÉ (committé) — créé par `ansible-vault create`
  playbooks/
    bootstrap.yml                 # installe Docker + prérequis (idempotent)
    deploy.yml                    # rsync code → rend .env + traefik-dynamic.yml → compose up --build → healthcheck
    backup.yml                    # dump Postgres + tar MinIO (rétention)
    restore.yml                   # drill de restauration NON destructif (DB scratch)
    templates/
      prod.env.j2                 # → /opt/newhere/infra/.env (secrets, 0600)
      traefik-dynamic.yml.j2      # → /opt/newhere/infra/traefik-dynamic.yml (routes)
  compose.prod.yml                # la stack (traefik, postgres, qdrant, minio, mailpit, auth, backend, frontend)
  docker-compose.yml              # stack de DÉV local (séparée) — ne pas confondre
  initdb/01-auth-schema.sql       # pré-crée le schéma `auth` pour GoTrue
backend/Dockerfile                # python:3.12-slim + uv ; alembic upgrade + uvicorn au boot
frontend/Dockerfile               # node/pnpm → build statique → nginx
frontend/nginx.conf               # SPA fallback
```

---

## 4. Déployer

### VM locale (Multipass) — boucle de test
```bash
sudo snap install multipass                       # une fois
multipass launch 22.04 --name newhere --cpus 2 --memory 4G --disk 20G
multipass info newhere | grep IPv4                # → reporter l'IP dans infra/inventory/local.ini
ssh-keygen -t ed25519 -f ~/.ssh/id_newhere_vm -N ""
multipass exec newhere -- bash -c "mkdir -p ~/.ssh; echo '$(cat ~/.ssh/id_newhere_vm.pub)' >> ~/.ssh/authorized_keys"

cd infra
ansible-playbook playbooks/bootstrap.yml
ansible-playbook playbooks/deploy.yml \
  --extra-vars "jwt_secret=$(openssl rand -hex 16) gotrue_jwt_secret=$(openssl rand -hex 16) internal_api_key=$(openssl rand -hex 16)"
```

### Staging réel (domaine + TLS + Stripe test) — `staging.newhere.fr`

Cible : app sur `app.staging.newhere.fr`, API `api.staging.newhere.fr`, plus `auth.`/`s3.`/`mail.`,
le tout en **HTTPS Let's Encrypt**, **Stripe en mode test réel**, derrière le **mur basic-auth**.
Tout pilote depuis le **Vault de staging** (`secrets/staging.vault.yml`, injecté `-e @`).

1. **DNS** (zone `newhere.fr`) — un seul wildcard suffit ; tout doit résoudre **avant** le déploiement
   (Let's Encrypt valide en HTTP-01 sur :80) :
   ```
   *.staging.newhere.fr.   A   <IP-du-VPS>
   ```
   Vérifier : `dig +short app.staging.newhere.fr api.staging.newhere.fr` → l'IP.
2. **Inventaire** : renseigner l'IP dans `inventory/staging.ini` + déposer la clé SSH publique sur l'hôte.
3. **Vault** : `cp secrets/staging.vault.example.yml secrets/staging.vault.yml`, remplir (secrets
   `openssl rand -hex 32`, `acme_email`, clé `sk_test_…`, ligne `basic_auth_users` via `htpasswd -nbB`),
   puis `ansible-vault encrypt secrets/staging.vault.yml`. Le Vault porte **toute** la config staging
   (`domain`, `app_host`, `enable_tls`, `payment_mode`, `enable_basic_auth`…) car les `vars:` du play
   priment sur l'inventaire → seul `-e @` (extra-vars) gagne.
4. **Prices Stripe** (compte test) : `make stripe-prices` → colle les 2 ids dans le Vault
   (`stripe_price_monthly` / `stripe_price_semiannual`).
5. **Déployer** (bootstrap se connecte en root + crée le user `newhere` ; deploy tourne en `newhere`) :
   ```bash
   cd infra
   ansible-playbook -i inventory/staging.ini playbooks/bootstrap.yml -e ansible_user=root
   ansible-playbook -i inventory/staging.ini playbooks/deploy.yml -e @secrets/staging.vault.yml --ask-vault-pass
   ```
6. **Webhook Stripe** : dans le dashboard Stripe (test), créer un endpoint vers
   **`https://api.staging.newhere.fr/webhooks/stripe`** → récupérer le `whsec_…`, le mettre dans le
   Vault (`stripe_webhook_secret`), **redéployer** (étape 5, deploy seul). Tant qu'il est vide, le
   webhook réel n'est pas vérifié.
7. **Seed démo** (pour la démo client — comptes connectables + tous les états, ADR/DEMO.md) :
   ```bash
   ansible-playbook -i inventory/staging.ini playbooks/seed-demo.yml \
     -e @secrets/staging.vault.yml --ask-vault-pass
   ```
   Lance `python -m app.db.seed_demo` **dans le conteneur backend** (idempotent, rejouable), puis
   peuple Qdrant via l'embedding worker (sauter : `-e run_embeddings=false`). Comptes créés (mot de
   passe **`coucou`**) : `admin@newhere.fr`, `user1..5@user.com`, `partner1..3@partner.com`.
8. **Smoke** : `https://app.staging.newhere.fr` (mur basic-auth → login `admin@newhere.fr`/`coucou` →
   `/auth/sync` → `/me`), un achat de billet test (carte `4242 4242 4242 4242`) → l'event arrive sur
   le webhook ; la reco affiche des events (embeddings peuplés à l'étape 7).

> TLS bascule via `enable_tls=true` (Vault) → `traefik-static.yml` rendu avec `:443` + resolver ACME
> + redirect `80→443`, et tous les routers passent en `websecure`. En lab (`enable_tls` absent) la
> stack reste en HTTP sur sslip.io, inchangée.

### Vrai VPS (prod) — déploiement MANUEL
1. Un VPS **EU** (GDPR, ADR-039). (TLS/domaine réel = étape de durcissement suivante ; pour démarrer
   on reste en HTTP via `<ip>.sslip.io`, comme le lab.)
2. Renseigner l'IP/host dans `infra/inventory/production.ini` + déposer la clé SSH publique sur l'hôte.
3. Créer le **Vault chiffré** une fois (cf. §5), secrets via Vault — jamais `--extra-vars` en prod.
4. Déployer (le Vault est injecté en `-e @` = précédence max, override les défauts dev du playbook) :
   ```bash
   cd infra
   ansible-playbook -i inventory/production.ini playbooks/bootstrap.yml --ask-vault-pass
   ansible-playbook -i inventory/production.ini playbooks/deploy.yml \
     -e @secrets/prod.vault.yml --ask-vault-pass
   ```
   (Domaine réel plus tard : ajouter `domain: mon-domaine.fr` dans le Vault + activer TLS, cf. checklist.)

---

## 5. Secrets — où ils vivent, comment ils transitent

### Inventaire des secrets
| Secret | Rôle | Aujourd'hui (lab) | Prod (cible) |
|---|---|---|---|
| `POSTGRES_PASSWORD` | mot de passe DB | défaut `newhere` | Vault, fort |
| `JWT_SECRET` | tokens stub backend | `--extra-vars` | Vault |
| `GOTRUE_JWT_SECRET` | **partagé** backend↔GoTrue (signe/vérifie les JWT réels) | `--extra-vars` | Vault |
| `INTERNAL_API_KEY` | endpoints internes (`/internal/*`) | `--extra-vars` | Vault |
| `MINIO_ACCESS_KEY` / `MINIO_SECRET_KEY` | accès objet | défaut `minioadmin` | Vault, rotés |
| `STRIPE_SECRET_KEY`, `BREVO_API_KEY`, `TWILIO_*`, `MISTRAL_API_KEY`, `SENTRY_DSN` | intégrations réelles (pas encore branchées) | — | Vault |

> ⚠️ `GOTRUE_JWT_SECRET` doit être **identique** côté `auth` (GoTrue) et côté `backend`, sinon le
> backend rejette les tokens GoTrue. `JWT_SECRET` (tokens stub) est distinct.

### Cycle de vie (du dépôt à l'hôte)
```
  Dépôt git                    Déploiement (Ansible)                 Hôte
 ┌──────────────┐   jamais    ┌─────────────────────────┐   SSH    ┌────────────────────────────┐
 │ .env.example │ ── de ────► │ --extra-vars (LAB)       │ ───────►│ /opt/newhere/infra/.env     │
 │ prod.env.j2  │  secrets    │   OU                     │  rsync  │   (root:root, mode 0600)    │
 │ (template)   │   réels     │ Ansible Vault (PROD,     │ +render │   rendu par prod.env.j2     │
 │ défauts dev  │             │  chiffré, ADR-033)       │         │                            │
 └──────────────┘             └─────────────────────────┘         │ docker compose --env-file  │
                                                                   │   → env des conteneurs      │
                                                                   └────────────────────────────┘
```
- **Dans le dépôt (committé)** : uniquement des **défauts de dev** + des `*.example`. **Jamais** de
  secret réel. (`infra/.env` est généré sur l'hôte, **gitignoré**.)
- **En transit** :
  - **Lab** : `--extra-vars "k=v"` → visible dans l'historique shell et `ps` ⇒ **OK jetable, JAMAIS prod**.
  - **Prod** : **Ansible Vault** — un fichier chiffré **committé** (`infra/secrets/prod.vault.yml`)
    passé en `-e @` au déploiement, déchiffré avec un *vault password* (jamais dans le dépôt :
    `--ask-vault-pass` ou un fichier hors-repo via `ANSIBLE_VAULT_PASSWORD_FILE`).
- **Au repos sur l'hôte** :
  - `/opt/newhere/infra/.env` (root, `0600`) — consommé par `docker compose --env-file`.
  - **Variables d'environnement des conteneurs** : visibles par quiconque a accès `docker` sur l'hôte
    (`docker inspect`). ⇒ restreindre l'accès SSH/docker de l'hôte.
- **SSH** : la **clé privée** vit sur le poste de contrôle (`~/.ssh/id_newhere_vm`, réf. `ansible.cfg`) ;
  la **publique** est dans `~/.ssh/authorized_keys` de l'utilisateur de l'hôte.

### Mettre en place Ansible Vault (prod)
Le Vault est un fichier **chiffré, committé** (`infra/secrets/prod.vault.yml`) ; son **mot de passe**
reste **hors dépôt** (`--ask-vault-pass`, ou un fichier `0600` via `ANSIBLE_VAULT_PASSWORD_FILE` —
gitignoré : `*.vault-pass`).

```bash
cd infra
# 1. Créer le Vault à partir du template (clés = celles de prod.vault.example.yml ; valeurs réelles).
ansible-vault create secrets/prod.vault.yml          # choisis le mot de passe du Vault (hors-repo)
#    Générer chaque secret avec : openssl rand -hex 32   (ne jamais réutiliser les défauts dev).

# 2. Déployer : le Vault est passé en -e @ (extra-vars = précédence MAXIMALE), ce qui override les
#    défauts dev présents dans le `vars:` de deploy.yml — sans toucher le playbook.
ansible-playbook -i inventory/production.ini playbooks/deploy.yml \
  -e @secrets/prod.vault.yml --ask-vault-pass

# Éditer / inspecter / changer le mot de passe / rotation :
ansible-vault edit  secrets/prod.vault.yml           # modifier (ex. ajouter STRIPE_SECRET_KEY plus tard)
ansible-vault view  secrets/prod.vault.yml           # lire sans éditer
ansible-vault rekey secrets/prod.vault.yml           # changer le mot de passe du Vault
# Rotation d'un secret = ansible-vault edit (nouvelle valeur) → redeploy.
```

> **Pourquoi `-e @` et pas `group_vars/all/vault.yml`** : les `vars:` du play `deploy.yml` ont une
> précédence **supérieure** aux `group_vars`, donc un Vault en group_vars serait ignoré au profit des
> défauts dev. Les `extra-vars` (`-e`) gagnent sur tout → le Vault pilote bien la prod. (Passer plus
> tard aux group_vars par inventaire impliquerait de retirer les défauts du play — différé.)

> Le Vault **grossit au fil des intégrations** : brancher Stripe/Brevo/Twilio/Mistral réels = ajouter
> leur clé via `ansible-vault edit` **et** la rendre dans `prod.env.j2`. C'est un fichier vivant.

---

## 6. Modes (par domaine — ADR-039)

**Cible staging = « tout réel sauf les notifications ».** Le Vault staging active : **`AUTH_MODE`**
(GoTrue) + **`STORAGE_MODE`** (MinIO) déjà réels, **`PAYMENT_MODE=real`** (Stripe test, ADR-058),
**`LLM_MODE=real`** (Mistral via clé API, ADR-054), **`ML_MODE=real`** (embeddings BGE-M3 + reranker
via les conteneurs **TEI** `tei-embeddings`/`tei-reranker`, ADR-052) et **`GEOCODING_MODE=real`**
(Photon/OSM, ADR-065). `INTEGRATIONS_MODE` reste `stub` mais chaque domaine est surchargé.

> **Seule exception : les notifications.** `NOTIFICATION_TRANSPORT=real` (Brevo/Twilio) **n'est pas
> codé** (`BrevoTwilioProvider` → `NotImplementedError`) ; le mettre crasherait le dispatch. Le
> staging garde donc **`dev_email` → Mailpit** (`mail.staging.newhere.fr`). Le rendre réel = écrire le
> provider + compte Brevo (SPF/DKIM/DMARC) + templates WhatsApp approuvés Meta (délai long).

> **TEI = lourd.** ~3,4 Go de modèles téléchargés au 1er boot (quelques minutes) + plusieurs Go de RAM
> résidents. Le backend n'attend PAS leur santé (warm-up en arrière-plan) ; la 1ʳᵉ reco/dédup après
> boot peut patienter. **Après déploiement, peupler Qdrant** : `POST /internal/embeddings/run` (header
> `X-Internal-Key: <internal_api_key>`) pour générer les vecteurs des events, sinon la reco est vide.

---

## 6b. Scraping planifié (timer systemd — ADR-036)

`deploy.yml` installe un **timer systemd** (`newhere-scrape.timer` → `newhere-scrape.service`, rendus
depuis `playbooks/templates/`) qui **tick chaque jour à 07:05 UTC** et appelle
`POST /internal/sources/run-due` (clé interne inline → service en `0600`). L'endpoint ne lance que les
sources **dues** : la vraie cadence est **hebdomadaire** et vit dans le cron `schedule` de chaque
source (`0 7 * * <jour>`), à étaler sur des jours différents pour ne pas tout lancer le même jour
(Occitanie = lundi). Idempotent (dédup `source_url`) → un tick rejoué ne crée pas de doublon.

```bash
systemctl list-timers newhere-scrape.timer     # prochain déclenchement
systemctl start newhere-scrape.service         # forcer un run-due maintenant
journalctl -u newhere-scrape.service           # logs du dernier run
```
- Désactiver : déployer avec `-e enable_scrape_timer=false` (l'env lance alors les scrapes à la main).
- Une source `schedule=null` (ex. la source fixture) n'est **jamais** lancée par le timer.

---

## 6c. Mot de passe sur le staging (`enable_basic_auth`)

En **staging**, on met les **UI navigables** derrière un seul mot de passe (basicAuth Traefik) :
l'app (`DOMAIN` — front + écrans admin du SPA), **Mailpit** (`mail.`) et un **dashboard Qdrant**
(`qdrant.`, exposé *uniquement* quand le flag est actif). `api.`/`auth.`/`s3.` **restent ouverts** :
le SPA les appelle en XHR cross-sous-domaine, où basicAuth ne peut pas s'afficher et casserait
CORS + l'iframe publique (ils sont déjà protégés par le login/RBAC de l'app). Par défaut **off** →
la **prod** n'a ni mot de passe ni route `qdrant.`.

Générer la ligne htpasswd (le `$` doit être protégé par des quotes simples) :

```bash
htpasswd -nbB admin 'mon-mot-de-passe'                       # → admin:$2y$...  (bcrypt)
printf 'admin:%s\n' "$(openssl passwd -apr1 'mon-mot-de-passe')"   # → admin:$apr1$...
```

Déployer le staging **avec** le mur (mettre `basic_auth_users` dans le Vault de staging, ou en
`--extra-vars` quotté) :

```bash
ansible-playbook -i inventory/staging.ini playbooks/deploy.yml \
  -e @secrets/staging.vault.yml --ask-vault-pass \
  -e enable_basic_auth=true
# (ou en lab, sans Vault :)
ansible-playbook -i inventory/local.ini playbooks/deploy.yml \
  -e enable_basic_auth=true -e 'basic_auth_users=admin:$2y$...'
```

- Dashboard Qdrant : `http://qdrant.<DOMAIN>/dashboard`. `qdrant.` exige le même DNS wildcard
  `*.DOMAIN` que `api.`/`mail.` (automatique sous sslip.io).
- **Astuce** : mettre `enable_basic_auth=true` dans `[newhere:vars]` de `inventory/staging.ini`
  pour ne pas le repasser à chaque déploiement ; la prod garde le défaut (flag omis → off).
- Traefik est en file-provider *watché* : le fichier re-rendu est rechargé sans redémarrage.

---

## 7. Backups & restauration (M10)

```bash
cd infra
ansible-playbook playbooks/backup.yml      # dump Postgres + tar MinIO → /opt/newhere/backups (rétention 7j)
ansible-playbook playbooks/restore.yml     # DRILL non destructif : restaure le dernier dump dans une DB scratch + vérifie
```
- **Postgres** = source de vérité (dump logique `pg_dump -Fc`, schémas `public` + `auth`).
- **MinIO** = assets (tar du volume).
- **Qdrant** = index **dérivé**, non sauvegardé (rebuildable via `/internal/embeddings/run`, ADR-006).
- **À planifier** : timer systemd / cron quotidien + **copie off-site** (rclone → S3/B2) + chiffrement
  des dumps au repos + monitoring du succès des backups.

---

## 8. ✅ Checklist de mise en production (sécurité & à ne pas oublier)

### Secrets
- [ ] **Tous** les secrets via **Ansible Vault** (plus de `--extra-vars`, plus de défauts dev).
- [ ] Régénérer **aléatoirement** chaque secret (`openssl rand -hex 32`) ; bannir `minioadmin`,
      `newhere`, `dev-only-change-me`, `CHANGE_ME_dev_only`.
- [ ] `GOTRUE_JWT_SECRET` identique backend↔GoTrue ; `JWT_SECRET` distinct.
- [ ] Vault password **hors dépôt** ; procédure de **rotation** documentée (re-chiffrer + redeploy).

### Réseau & TLS
- [ ] **HTTPS** : entrypoint Traefik `:443` + resolver ACME (Let's Encrypt), redirection `:80→:443`,
      **HSTS**. (sslip.io = local uniquement.)
- [ ] **Firewall** (ufw/security groups) : n'ouvrir que **80/443** (+ SSH). Postgres/Qdrant/MinIO/GoTrue
      ne publient **aucun** port hôte (déjà le cas) — **retirer le `ports: 8000` du backend** (passer
      uniquement par Traefik).
- [ ] `CORS_ORIGINS` = le **vrai domaine** (jamais `*`).
- [ ] **Pas de `docker.sock`** monté (déjà le cas avec le file-provider). 

### Auth / e-mail / storage
- [ ] GoTrue : **`GOTRUE_MAILER_AUTOCONFIRM=false`** (confirmation e-mail réelle), `SITE_URL` /
      `URI_ALLOW_LIST` = vrai domaine, **rate-limits**, signup invite-only si voulu.
- [ ] **Retirer Mailpit** de la prod (catcher de dev) + le sous-domaine `mail.` ; brancher un **SMTP
      réel** (Brevo, ADR-020) côté GoTrue **et** côté app (`NOTIFICATION_TRANSPORT=real`).
- [ ] MinIO : changer `minioadmin`, **ne pas exposer la console** `:9001`, policy bucket restrictive,
      `MINIO_PUBLIC_URL` en HTTPS ; envisager un S3 managé.

### Données & conformité
- [ ] VPS **EU** ; **DPA** signés (Stripe/Brevo/Twilio) ; revue RGPD (ADR-015 déjà implémenté côté app).
- [ ] `POSTGRES_PASSWORD` fort ; DB non exposée (déjà le cas).
- [ ] **Backups** : timer quotidien + **copie off-site chiffrée** + **drill de restauration** régulier
      (déjà outillé : `restore.yml`).

### Exploitation
- [ ] **Pinner les images** : `qdrant:latest`, `minio:latest`, `mailpit:latest`, `traefik:v3.1` →
      versions fixes ; mises à jour suivies (Dependabot/Renovate).
- [ ] **M9 Observabilité** : `SENTRY_DSN`, healthchecks/uptime (Uptime Kuma), centralisation des logs
      (`LOG_FORMAT=json` déjà en place), **alertes**.
- [ ] **Patching OS** (unattended-upgrades) ; **SSH durci** (clé only, pas de root password, fail2ban).
- [ ] **Migrations** : `alembic upgrade` tourne au boot du backend (OK mono-instance). En multi-instance,
      séparer l'étape migration de l'app.
- [ ] **Registry + déploiement zéro-downtime** (build en CI → push → pull sur l'hôte) au lieu du
      build-on-host ; healthcheck avant bascule.

### Intégrations « make-real » (avant ouverture au public)
- [ ] Stripe (webhooks signés), Brevo (domaine e-mail SPF/DKIM/DMARC), Twilio WhatsApp (templates
      approuvés Meta — **délai long**), OTP téléphone, Mistral (clé) si reco/structuration réelles.

---

## 9. Pièges connus (déjà gérés — pour ne pas re-creuser)
- **Traefik docker-provider KO sur Docker ≥ 28** (« client version 1.24 is too old ») → on utilise le
  **file-provider** (ADR-056). Ne pas re-tenter le docker-provider sans socket-proxy.
- **pnpm via corepack** prend la v11 (cassée sur node 20) → le Dockerfile **pin pnpm 9** (lockfile 9.0).
- **Variable Ansible auto-référente** (`x: "{{ x | default(...) }}"`) → récursion ; mettre des défauts
  simples (les `--extra-vars`/Vault surchargent déjà).
- **sslip.io** = local seulement (pas de TLS Let's Encrypt sur IP privée).
