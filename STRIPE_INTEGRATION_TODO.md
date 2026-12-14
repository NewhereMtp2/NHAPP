# Stripe Checkout — suivi d'intégration

Décision (14/12/2026) : on garde la **page Checkout hébergée** par Stripe (ADR-058, « Option 1 » du
cahier des charges paiements). Le formulaire intégré (`ui_mode: "form"`) proposé par Checkout Studio
n'est **pas** adopté ; seuls ses réglages compatibles avec la page hébergée sont appliqués.

## Values to Replace

Aucune valeur provisoire : `mode`, `line_items` (Price statique pour les abonnements, `price_data`
dynamique pour les billets) et les URL de retour (`success_url` / `cancel_url`) sont déjà réels.

## Configured Parameters

**Fichier :** [backend/app/providers/payments.py](backend/app/providers/payments.py)

| Paramètre | Valeur | Remarque |
|-----------|--------|----------|
| billing_address_collection | `auto` | |
| phone_number_collection | `{enabled: false}` | |
| automatic_tax | `{enabled: false}` | La TVA reste en Tax Rates manuels (TTC) |
| payment_method_collection | `always` | Abonnements uniquement |
| submit_type | `auto` | Paiements uniques uniquement (refusé par Stripe en abonnement) |

Non appliqués (propres au formulaire intégré) : `ui_mode: "form"`, `integration_identifier`,
`return_url`, et le code client Stripe.js / `initCheckoutFormSdk`.

## Setup

- `backend/.env` : `PAYMENT_MODE`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_*`,
  `STRIPE_TAX_RATE_ID` (voir `backend/.env.example`). Staging : Ansible Vault.
- Pas de clé publique nécessaire côté frontend : la page hébergée est ouverte par redirection.
- SDK Python `stripe` 16.1 (API `2026-10-28.endive`).

## Fonctionnement

1. Le frontend appelle l'API (abonnement ou billet) ; le serveur calcule le montant et crée la session.
2. Le navigateur est redirigé vers `session.url` (page Stripe).
3. Le webhook signé `checkout.session.completed` finalise la commande (`complete_*`), de façon idempotente.

## Tests

Carte `4242 4242 4242 4242`, date future, CVC quelconque. 3-D Secure : `4000 0027 6000 3184`.
Webhooks en local : `stripe listen --forward-to localhost:8000/webhooks/stripe`.

## Prochaines étapes

- Lot D : Stripe Connect (comptes Express, paiements directs, commission) — voir le cahier des
  charges paiements.

## Ressources

- https://support.stripe.com
- https://docs.stripe.com/mcp
