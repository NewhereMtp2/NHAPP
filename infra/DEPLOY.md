# NewHere — Déploiement (Ansible + Docker Compose)

Réf. ADR-010 (local→staging→prod), ADR-011 (Ansible), ADR-033 (secrets/Vault), ADR-039
(GoTrue/MinIO self-hosted), ADR-056 (conteneurisation + pipeline de déploiement).

> **État actuel** : stack complète **validée sur une VM Multipass locale** en mode *stub-first*
> (auth GoTrue + storage MinIO réels ; paiements / notifications / ML en stub). TLS, Ansible Vault,
> et copie off-site des backups sont **documentés mais pas encore branchés** — voir la checklist prod.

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

### Vrai VPS (staging/prod)
1. Un VPS **EU** (GDPR, ADR-039), un **domaine** pointant dessus (A record + wildcard `*.domaine`).
2. Un `infra/inventory/production` avec l'IP/host + `ansible_user`.
3. Les secrets via **Ansible Vault** (cf. §5), pas `--extra-vars`.
4. `domain=mon-domaine.fr` (override la valeur sslip.io) + activer **TLS** (cf. checklist).
5. `ansible-playbook -i inventory/production playbooks/bootstrap.yml && ansible-playbook -i inventory/production playbooks/deploy.yml`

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
  - **Prod** : **Ansible Vault** — un fichier chiffré (ex. `inventory/group_vars/all/vault.yml`)
    déchiffré au déploiement avec un *vault password* (jamais dans le dépôt : `--ask-vault-pass` ou un
    fichier hors-repo via `ANSIBLE_VAULT_PASSWORD_FILE`).
- **Au repos sur l'hôte** :
  - `/opt/newhere/infra/.env` (root, `0600`) — consommé par `docker compose --env-file`.
  - **Variables d'environnement des conteneurs** : visibles par quiconque a accès `docker` sur l'hôte
    (`docker inspect`). ⇒ restreindre l'accès SSH/docker de l'hôte.
- **SSH** : la **clé privée** vit sur le poste de contrôle (`~/.ssh/id_newhere_vm`, réf. `ansible.cfg`) ;
  la **publique** est dans `~/.ssh/authorized_keys` de l'utilisateur de l'hôte.

### Mettre en place Ansible Vault (à faire pour la prod)
```bash
cd infra
ansible-vault create inventory/group_vars/all/vault.yml      # y mettre postgres_password, jwt_secret, …
# au déploiement :
ansible-playbook -i inventory/production playbooks/deploy.yml --ask-vault-pass
```

---

## 6. Modes (par domaine — ADR-039)

`compose.prod.yml` tourne aujourd'hui : `INTEGRATIONS_MODE=stub` (paiements/ML),
**`AUTH_MODE=real`** (GoTrue), **`STORAGE_MODE=real`** (MinIO), `NOTIFICATION_TRANSPORT=dev_email`
(→ Mailpit). Passer une intégration en réel = brancher sa clé (Vault) + flipper son mode.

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
