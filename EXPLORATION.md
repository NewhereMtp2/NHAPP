# Exploration locale — parcours abonné avec auth GoTrue

> But : tester ce qui existe à date, en se connectant via **GoTrue** (auth réelle).
> L'UI du SPA est encore un squelette (écrans `/app` `/partner` `/admin` = placeholders) ;
> on explore donc : **navigateur** pour home/login/widget public, **API** (Swagger `/docs` ou curl)
> pour le cœur métier, avec le **token GoTrue**. Les emails atterrissent dans **Mailpit**.

## 0. Préparation
```bash
cp backend/.env.example backend/.env       # config backend (DB, GoTrue, SMTP/Mailpit, MinIO…)
cp frontend/.env.example frontend/.env     # optionnel (les défauts VITE_* marchent déjà)
# Dans backend/.env : activer GoTrue tout en gardant le reste en stub (paiement/reco/llm)
#   AUTH_MODE=real
#   STORAGE_MODE=real            # optionnel (uploads MinIO)
#   NOTIFICATION_TRANSPORT=dev_email   # déjà par défaut dans l'exemple → emails dans Mailpit
#   INTEGRATIONS_MODE=stub       # paiement/embeddings restent stub → /dev/stripe/complete OK

make up-full                     # postgres + mailpit + auth(GoTrue) + minio + qdrant
make migrate && make seed && make storage-init

# Backend (port API par défaut 8000) :
cd backend && .venv/bin/uvicorn app.main:app --reload
# Frontend (port custom 5273) — autre terminal :
make front   # = source nvm + nvm use 20 + pnpm dev, in one shell → http://localhost:5273
# (équivalent manuel, SANS parenthèses sinon nvm reste dans le sous-shell :
#   cd frontend && source ~/.nvm/nvm.sh && nvm use 20 && pnpm dev )

# Indexer les events publiés pour la reco :
curl -s -XPOST localhost:8000/internal/embeddings/run -H 'X-Internal-Key: dev-internal-key'
```
URLs utiles : SPA http://localhost:5273 · API docs http://localhost:8000/docs · Mailpit http://localhost:8025

## 1. Navigateur — parcours user normal (cliquable de bout en bout)
1. http://localhost:5273 → accueil → **Créer un compte** (`/register`) : email + mot de passe
   (GoTrue auto-confirme en dev → connecté direct). Le SPA appelle `POST /auth/sync`.
2. Tu arrives sur `/app` :
   - **Abonnement requis** (gate 402) → bouton **S'abonner (test)** (checkout stub + webhook simulé) → débloqué.
   - **Définir ma ville (Montpellier)** → renseigne ville + centres d'intérêt.
   - **Événements** + **Recommandés pour vous** s'affichent → bouton **S'inscrire** sur un event.
   - **Se déconnecter** en haut à droite.
3. Re-login : http://localhost:5273/login. (Redirige vers `/admin` si le compte est admin, sinon `/app`.)
4. Widget public (sans auth) : http://localhost:5273/public/events/concert-au-parc.

## 1bis. Se connecter en admin NewHere
1. Crée/identifie un compte via `/register` (ex. `admin@newhere.io`) et connecte-toi une fois
   (pour que `/auth/sync` crée la ligne `public.users`).
2. Donne-lui le rôle :
   ```bash
   make dev-admin EMAIL=admin@newhere.io
   ```
3. Recharge la page (le SPA re-sync les rôles) → l'écran **/admin** est accessible
   (file de modération des événements scrappés : Approuver / Rejeter).
   Pour remplir la file : ingère un fixture (cf §3 ci-dessous `POST /internal/scraped-events`).

## 1ter. Espace partenaire
1. Crée/identifie un compte via `/register` et connecte-toi une fois.
2. Donne-lui le rôle partenaire (raccourci dev — crée org + partner à Montpellier) :
   ```bash
   make dev-partner EMAIL=ton-email@example.com
   ```
   …ou via l'**onboarding admin** (recommandé, cf §1quater) : l'admin crée le partenaire et
   génère un lien d'invitation que tu acceptes.
3. Recharge → lien **Partenaire** dans l'en-tête de `/app`, ou va sur **/partner** :
   créer un événement (catégories, date, récurrence, gratuit/payant, brouillon/publié),
   puis **Publier/Dépublier** ; un event publié a un lien **page publique** et apparaît côté user.

## 1quater. Onboarding partenaire depuis l'admin
1. Sur **/admin**, section **Partenaires** : crée un partenaire (nom + ville).
2. Sur la ligne du partenaire : **Générer une invitation** (email optionnel → si renseigné,
   un mail MJML part vers Mailpit ; sinon lien ouvert). Le lien `…/partner/accept?token=…` s'affiche.
3. Ouvre le lien avec un **autre compte connecté** (ou le compte ciblé) → page **Accepter** →
   le compte devient `partner_admin` du partenaire et atterrit sur `/partner`.

## 2. API avec le token GoTrue (le cœur métier)
Récupérer un token (même identifiants) :
```bash
TOKEN=$(curl -s "localhost:9999/token?grant_type=password" -H 'content-type: application/json' \
  -d '{"email":"explorer@newhere.io","password":"Password123!"}' \
  | python -c 'import sys,json;print(json.load(sys.stdin)["access_token"])')
H="Authorization: Bearer $TOKEN"
```
> Astuce : sur http://localhost:8000/docs, clique **Authorize** et colle `Bearer <token>` pour tout tester au clic.

```bash
# a) Provisionner / récupérer le profil (le SPA le fait déjà au login)
curl -s -XPOST localhost:8000/auth/sync -H "$H"            # -> {id,email,roles:["user"],city_id:null}

# b) Le gate d'abonnement bloque l'app
curl -s -o /dev/null -w "%{http_code}\n" localhost:8000/events -H "$H"   # -> 402 subscription_required

# c) S'abonner (Stripe stub) puis simuler le webhook
SUB=$(curl -s -XPOST localhost:8000/billing/create-subscription-checkout -H "$H" \
  -H 'content-type: application/json' -d '{"plan":"monthly"}' \
  | python -c 'import sys,json;print(json.load(sys.stdin)["subscription_id"])')
curl -s -XPOST localhost:8000/dev/stripe/complete -H 'content-type: application/json' \
  -d "{\"kind\":\"subscription\",\"id\":\"$SUB\"}"          # -> status: active

# d) App débloquée → choisir sa ville + catégories
curl -s -o /dev/null -w "%{http_code}\n" localhost:8000/events -H "$H"   # -> 200
curl -s -XPATCH localhost:8000/profile -H "$H" -H 'content-type: application/json' \
  -d '{"city_slug":"montpellier","preferred_category_slugs":["concert","outdoor"]}'

# e) Découverte + reco
curl -s localhost:8000/events -H "$H" | python -m json.tool | head -40
curl -s localhost:8000/recommendations/events -H "$H" | python -m json.tool

# f) S'inscrire à une occurrence
OCC=$(curl -s localhost:8000/events/concert-au-parc -H "$H" \
  | python -c 'import sys,json;print(json.load(sys.stdin)["occurrences"][0]["id"])')
curl -s -XPOST "localhost:8000/occurrences/$OCC/register" -H "$H"        # -> status: registered
```

## 3. Emails dans Mailpit (http://localhost:8025)
- **Email lié à l'auth GoTrue** (déclenchable tout de suite) :
  ```bash
  curl -s -XPOST localhost:9999/recover -H 'content-type: application/json' \
    -d '{"email":"explorer@newhere.io"}'
  ```
  → un email "Reset password" apparaît dans Mailpit.
- **Email de notif applicative** (reco) — pas encore d'endpoint HTTP, le déclencher en direct :
  ```bash
  cd backend && .venv/bin/python -c "
  from app.db.session import SessionLocal; from sqlalchemy import select
  from app.models.user import User; from app.services.notifications import notify_recommendation
  db=SessionLocal(); u=db.execute(select(User).where(User.email=='explorer@newhere.io')).scalar_one()
  notify_recommendation(db,u,'Concert au parc'); db.commit(); print('sent')"
  ```
  → email **HTML MJML** dans Mailpit. Un canal `whatsapp` arriverait préfixé `[whatsapp]`.

## 1quinquies. Check-in (QR + manuel)
1. Côté **partenaire** (`/partner`) ou **admin** : bouton **Check-in** sur un événement →
   page `/occurrence/{id}/checkin` : **QR** à afficher à l'entrée + liste des inscrits avec
   **Présent / Absent** (marquage manuel, réservé au propriétaire du partenaire ou à un admin).
2. Côté **participant** : scanner le QR (ou ouvrir le lien `…/checkin?occ=…&code=…`) en étant
   connecté → check-in automatique (méthode `qr`). Il faut être inscrit à l'occurrence.

## Limites connues (à date)
- Écrans `/app` `/partner` `/admin` = placeholders (pas encore de parcours cliquable complet).
- Exploration **admin** (file de modération scraping, etc.) : l'utilisateur GoTrue n'est pas admin.
  Donner le rôle : `docker exec -it newhere-postgres psql -U newhere -d newhere` puis
  `INSERT INTO user_roles (id,user_id,role,created_at) SELECT gen_random_uuid(), id, 'super_admin', now() FROM users WHERE email='explorer@newhere.io';`
  (ou explorer l'admin via le chemin stub : `INTEGRATIONS_MODE` complet stub + `POST /dev/login {email:"admin@newhere.io"}`).
- Pas encore de vrai Stripe/Brevo/Twilio : checkout et envois sont simulés (stub + Mailpit).
