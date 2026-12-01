# Questions ouvertes — à trancher avec NewHere

Questions produit/business non encore tranchées, sorties de la revue du brain (2026-06-09). À répondre puis propager dans le brain (ADR + fichiers impactés).

## 1. Flux de revenus des events payants partenaires

Un partenaire crée un event payant : **qui encaisse le prix du billet ?**
- Compte Stripe NewHere (NewHere encaisse tout, reversement manuel/différé au partenaire) ?
- Stripe Connect (le partenaire encaisse directement, NewHere prend une commission) ?

Hypothèse de travail au MVP (à confirmer) : **NewHere encaisse**, reversement manuel hors-plateforme ; payout automatisé en *Later* (cf `10-backlog`).
Impacts si tranché : ADR paiements, `02` Payments, `05` (champ commission/part partenaire ?), Stripe setup.

## 2. Notifications de match pour les attendees anonymes

> **Tranché pour le MVP (ADR-050)** : notif de match anonyme = **email uniquement**, **langue FR par défaut**,
> base légale = la **checkbox de consentement matching** à l'inscription anonyme. Reste à confirmer/affiner :
> langue (déduire de l'iframe ? choisir à l'inscription ?) et canal WhatsApp éventuel — non bloquant.

Un anonyme inscrit à un event a un **email** mais **pas de `locale`, pas de téléphone, pas de `notification_preferences`**.
- ~~Le notifie-t-on quand un match se produit ?~~ → **oui, email** (`_notify_match` étendu, ADR-050).
- **Dans quelle langue ?** MVP = **FR** ; à raffiner (langue iframe ? choix à l'inscription ?).
- La **checkbox de consentement matching** à l'inscription anonyme sert de base légale (MVP) ; à valider juridiquement.

## 3. Liaison anonyme → compte créé plus tard

Le persona anonyme « crée un compte plus tard ». **Faut-il rattacher** ses tickets/participations/matchs antérieurs (par email) au nouveau compte, ou repart-il de zéro ? (Flow de merge non spécifié.)

## 4. Cold-start des recommandations

Pour un **nouvel utilisateur sans historique**, sur quoi bootstrap-t-on la reco au tout début ? (catégories préférées + langues parlées + embedding des interests déclarés uniquement ? events populaires de la ville en fallback ?)

## 5. Porte B — CGV à l'achat et CGU du compte (ADR-093)

Un acheteur invité coche « 18 ans ou plus » + **CGV** à l'achat ; à l'activation « en 1 clic » on ne lui redemande rien. **Ces cases valent-elles acceptation des CGU du compte**, ou faut-il une case CGU à l'activation ? (Actuellement : elles valent acceptation — à valider par le conseil juridique.) Les URL CGV sont aussi à fournir (le lien pointe aujourd'hui vers les CGU).
