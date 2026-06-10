# Exploration locale — parcours abonné avec auth GoTrue

> But : tester ce qui existe à date, en se connectant via **GoTrue** (auth réelle).
> L'UI du SPA est encore un squelette (écrans `/app` `/partner` `/admin` = placeholders) ;
> on explore donc : **navigateur** pour home/login/widget public, **API** (Swagger `/docs` ou curl)
> pour le cœur métier, avec le **token GoTrue**. Les emails atterrissent dans **Mailpit**.

## 0. Préparation
```bash
cp .env.example .env
# Dans .env : activer GoTrue tout en gardant le reste en stub (paiement/reco/llm)
#   AUTH_MODE=real
#   STORAGE_MODE=real            # optionnel (uploads MinIO)
#   NOTIFICATION_TRANSPORT=dev_email
#   INTEGRATIONS_MODE=stub       # paiement/embeddings restent stub → /dev/stripe/complete OK

make up-full                     # postgres + mailpit + auth(GoTrue) + minio + qdrant
make migrate && make seed && make storage-init

# Backend (port API par défaut 8000) :
cd backend && .venv/bin/uvicorn app.main:app --reload
# Frontend (port custom 5273) — autre terminal :
cd frontend && (source ~/.nvm/nvm.sh && nvm use 20) && pnpm dev   # http://localhost:5273

# Indexer les events publiés pour la reco :
curl -s -XPOST localhost:8000/internal/embeddings/run -H 'X-Internal-Key: dev-internal-key'
```
URLs utiles : SPA http://localhost:5273 · API docs http://localhost:8000/docs · Mailpit http://localhost:8025

## 1. Navigateur (ce qui est cliquable)
1. http://localhost:5273 → page d'accueil (i18n fr/en/es), boutons vers les surfaces.
2. **Créer un compte GoTrue** (pas d'écran d'inscription pour l'instant) :
   ```bash
   curl -s -XPOST localhost:9999/signup -H 'content-type: application/json' \
     -d '{"email":"explorer@newhere.io","password":"Password123!"}' | head -c 200
   ```
3. http://localhost:5273/login → se connecter avec `explorer@newhere.io / Password123!`.
   Le SPA stocke la session GoTrue et appelle `POST /auth/sync` (provisionne `public.users`),
   puis va sur `/app` (placeholder "Mon espace" — pas encore d'écrans métier).
4. Widget public (sans auth) : http://localhost:5273/public/events/concert-au-parc
   → détail event + formulaire d'inscription anonyme (nom+email) → confirmé.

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

## Limites connues (à date)
- Écrans `/app` `/partner` `/admin` = placeholders (pas encore de parcours cliquable complet).
- Exploration **admin** (file de modération scraping, etc.) : l'utilisateur GoTrue n'est pas admin.
  Donner le rôle : `docker exec -it newhere-postgres psql -U newhere -d newhere` puis
  `INSERT INTO user_roles (id,user_id,role,created_at) SELECT gen_random_uuid(), id, 'super_admin', now() FROM users WHERE email='explorer@newhere.io';`
  (ou explorer l'admin via le chemin stub : `INTEGRATIONS_MODE` complet stub + `POST /dev/login {email:"admin@newhere.io"}`).
- Pas encore de vrai Stripe/Brevo/Twilio : checkout et envois sont simulés (stub + Mailpit).
