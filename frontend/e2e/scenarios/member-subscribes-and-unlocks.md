# Un membre s'abonne et déverrouille l'app

> Partie « gate abonnement » de la story API `test_story_member_signs_up_pays_registers_and_checks_in`.
> Inscription / check-in / matching relèvent des parcours cross-user (briefs séparés, à générer quand
> l'UI + le seed déterministe `POST /dev/seed` sont en place — ADR-061).

- **Critère lié** : `08-acceptance-tests.md` → « An account without an active subscription gets
  402/403 on app endpoints » + « Auth, billing/checkout, account, health and `/public/*` are reachable ».
- **ADR** : ADR-016 (l'abonnement déverrouille toute l'app).
- **Acteurs** : Alice (nouveau membre).
- **Préconditions / seed** : base de dev seedée (`make seed`). Aucune donnée créée par le test.

## Étapes (business)
1. Alice se connecte (compte neuf) et ouvre le tableau de bord `/app`.
2. Sans abonnement, l'app est verrouillée : elle voit l'écran « Abonnement requis ».
3. Alice active l'abonnement mensuel de test.

## Attendus
- L'écran « Abonnement requis » disparaît.
- Les sections membres s'affichent (la section « Événements » devient visible).
