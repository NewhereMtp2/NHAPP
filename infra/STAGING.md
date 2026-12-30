# NewHere — Staging : provisionner → déployer → seeder

Runbook **essentiel** pour mettre le staging en ligne sur `staging.newhere.fr`. Référence détaillée :
[`DEPLOY.md`](./DEPLOY.md). Toutes les commandes se lancent depuis `infra/`.

**Ce que tu obtiens :** la stack complète en HTTPS, **tout en réel** (GoTrue, MinIO, Stripe *test*,
Mistral, embeddings BGE-M3/reranker, géocodage Photon), derrière un **mur basic-auth**.
**Seule exception :** les notifications partent dans **Mailpit** (`mail.staging.newhere.fr`) — le
provider Brevo/Twilio réel n'est pas codé.

| Service | URL |
|---|---|
| App | `https://app.staging.newhere.fr` |
| API | `https://api.staging.newhere.fr` |
| Auth (GoTrue) | `https://auth.staging.newhere.fr` |
| Storage (MinIO) | `https://s3.staging.newhere.fr` |
| Mails (Mailpit) | `https://mail.staging.newhere.fr` |

---

## 0. Prérequis (une fois)

**Poste de contrôle** (ta machine) : `ansible` installé, clé SSH du lab `~/.ssh/id_newhere_vm`
(réf. `ansible.cfg`). Vérifie : `ansible --version`.

**VPS** : EU (RGPD), **Ubuntu 22.04**, **dédié**, **≥ 8 Go RAM** (les modèles TEI sont gourmands ;
4 Go = risque d'OOM), ports 80/443 libres.

**DNS** (zone `newhere.fr`) — **avant** tout déploiement (Let's Encrypt valide en HTTP-01) :
```
*.staging.newhere.fr.   A   <IP_DU_VPS>
```
Vérifie : `dig +short app.staging.newhere.fr api.staging.newhere.fr` → doit renvoyer l'IP.

**Secrets sous la main** : clé Stripe `sk_test_…`, clé `mistral_api_key`, un mot de passe pour le mur
basic-auth, un mot de passe de Vault (reste hors-repo).

---

## 1. Inventaire + clé SSH

1. Mettre l'IP dans `inventory/staging.ini` (`ansible_host=<IP>`, `ansible_user=ubuntu`).
2. Déposer la clé publique sur le VPS :
   ```bash
   ssh-copy-id -i ~/.ssh/id_newhere_vm.pub ubuntu@<IP>
   ```

## 2. Vault chiffré (toute la config staging vit ici)

```bash
cp secrets/staging.vault.example.yml secrets/staging.vault.yml
# Remplir : secrets via `openssl rand -hex 32`, acme_email, sk_test_…, mistral_api_key,
# et basic_auth_users via :  htpasswd -nbB admin 'TON_MDP'      (garder les quotes simples)
ansible-vault encrypt secrets/staging.vault.yml          # choisir le mot de passe du Vault
```
> Le Vault porte `domain`, `app_host`, `enable_tls`, `enable_basic_auth`, `payment_mode=real`,
> `llm_mode=real`, `ml_mode=real`, `geocoding_mode=real` + tous les secrets. Édition ultérieure :
> `ansible-vault edit secrets/staging.vault.yml`.

## 3. Prices Stripe (compte test, une fois)

```bash
make stripe-prices       # imprime STRIPE_PRICE_MONTHLY / STRIPE_PRICE_SEMIANNUAL
```
Coller les 2 ids dans le Vault (`ansible-vault edit …`).

---

## 4. Provisionner + déployer

Le **1er bootstrap se connecte en `root`** (défaut Hostinger) et crée un user **`newhere`**
(moindre privilège : sudo + groupe docker + la clé SSH). `deploy.yml`/`seed` tournent ensuite **en
`newhere`** (déjà dans l'inventaire). Le **login root reste actif** (filet de sécurité).

```bash
ansible-playbook -i inventory/staging.ini playbooks/bootstrap.yml -e ansible_user=root   # Docker + user newhere
ansible-playbook -i inventory/staging.ini playbooks/deploy.yml \
  -e @secrets/staging.vault.yml --ask-vault-pass                                          # build + up + TLS (as newhere)
```
Au 1er boot, Traefik émet les certs Let's Encrypt et les conteneurs **TEI téléchargent ~3,4 Go** de
modèles (quelques minutes). La migration Alembic tourne au boot du backend.

## 5. Webhook Stripe → redéployer

Dans le dashboard Stripe (**test**) → Developers → Webhooks → *Add endpoint* :
```
https://api.staging.newhere.fr/webhooks/stripe
```
Copier le `whsec_…` → `ansible-vault edit secrets/staging.vault.yml` (`stripe_webhook_secret`) →
relancer **`deploy.yml`** (étape 4, 2ᵉ commande).

## 6. Seeder la démo

```bash
ansible-playbook -i inventory/staging.ini playbooks/seed-demo.yml \
  -e @secrets/staging.vault.yml --ask-vault-pass
```
> Règle des 12 caractères (ADR-112) : avant de créer de nouveaux comptes de démo, mettre
> `gotrue_password_strict: "false"` dans le Vault de staging puis redéployer. Les comptes existants continuent de fonctionner.

Crée les comptes connectables (mot de passe **`coucou`**) + tous les états DB, puis peuple Qdrant
(reco non vide). **Idempotent** → relance-le juste avant la démo pour repartir propre.

| Compte | Rôle |
|---|---|
| `admin@newhere.fr` | back-office |
| `user1@user.com` … `user5@user.com` | abonné actif / semestriel / en résiliation / sans abo / anonymisé |
| `partner1@partner.com` … `partner3@partner.com` | partenaires + offres + invitation en attente |

Détail des états : [`../DEMO.md`](../DEMO.md). Sauter les embeddings : `-e run_embeddings=false`.

## 7. Smoke test

- `https://app.staging.newhere.fr` → ouvert aux bêta-testeurs (plus de mur depuis ADR-090) → login `admin@newhere.fr` / `coucou`. Mailpit/Qdrant restent derrière le mur ; `-e basic_auth_app=true` le remet sur l'app.
- Achat de billet test : carte `4242 4242 4242 4242`, date future, CVC quelconque → l'achat doit
  remonter via le webhook ; le mail de confirmation arrive sur `mail.staging.newhere.fr`.
- La page reco affiche des events (embeddings peuplés à l'étape 6).
- **Iframes publiques** (ADR-077) : `https://app.staging.newhere.fr/public/events` et
  `/public/offers` doivent s'ouvrir **sans** demander le mot de passe (navigation privée pour
  vérifier). Si le mur apparaît, le routeur `public-embed` n'est pas passé — re-déployer.

## 7b. Intégrer les iframes dans WordPress

Deux widgets autonomes, à coller tels quels dans une page (bloc « HTML personnalisé ») :

```html
<!-- Les événements à venir -->
<iframe src="https://app.staging.newhere.fr/public/events"
        width="100%" height="1200" style="border:0" loading="lazy"
        title="Les événements à venir"></iframe>

<!-- Services & Produits -->
<iframe src="https://app.staging.newhere.fr/public/offers"
        width="100%" height="1200" style="border:0" loading="lazy"
        title="Services & Produits"></iframe>
```

Chaque liste est paginée (12 par page) et filtrable ; un clic sur un événement ouvre, **dans
l'iframe**, la page d'inscription/paiement anonyme existante (`/public/events/<slug>`). En prod,
remplacer `app.staging.newhere.fr` par le domaine de production.

> L'iframe ne se redimensionne pas toute seule : fixer une `height` généreuse, ou ajouter côté
> WordPress un script `postMessage` si le besoin se confirme (non fait, cf. ADR-077 « Deferred »).

---

## Cheatsheet (sur le VPS, `cd /opt/newhere/infra`)

```bash
docker compose --env-file .env -f compose.prod.yml ps                 # état des conteneurs
docker compose --env-file .env -f compose.prod.yml logs -f backend    # logs API
docker compose --env-file .env -f compose.prod.yml logs -f traefik    # debug TLS / ACME
docker compose --env-file .env -f compose.prod.yml restart backend
```

Depuis le poste de contrôle :
```bash
# Re-déployer après un changement de code/secret
ansible-playbook -i inventory/staging.ini playbooks/deploy.yml -e @secrets/staging.vault.yml --ask-vault-pass
# Re-seeder (état propre)
ansible-playbook -i inventory/staging.ini playbooks/seed-demo.yml -e @secrets/staging.vault.yml --ask-vault-pass
# Sauvegarde DB + assets / drill de restauration
ansible-playbook -i inventory/staging.ini playbooks/backup.yml --ask-vault-pass
ansible-playbook -i inventory/staging.ini playbooks/restore.yml --ask-vault-pass
```

## Galères fréquentes

- **Cert TLS non émis** → un host ne résout pas vers le VPS, ou :80 bloqué. Vérifier `dig`, le
  firewall (ouvrir 80/443), et `logs -f traefik`.
- **502 sur l'app** → backend pas encore healthy (migration/boot). `logs -f backend`.
- **Reco vide / lente au début** → TEI encore en warm-up. Réessayer l'étape 6 (elle a des retries).
- **Compte démo ne se connecte pas** → GoTrue injoignable au seed. Relancer l'étape 6 stack up.
- **Webhook Stripe en échec** → `stripe_webhook_secret` vide/erroné dans le Vault → re-déployer.
