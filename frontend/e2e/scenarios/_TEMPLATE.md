# <Titre business du scénario>

> Brief business (source d'intention + preuve client). Le LLM en génère le `.spec.ts` dans
> `frontend/e2e/tests/`. Le `.spec.ts` committé est la vérité d'exécution ; ce `.md` n'est PAS
> exécuté → garder business-level (aucun sélecteur CSS), et le `.ts` porte un header de liaison.

- **Critère lié** : `08-acceptance-tests.md` → « <copier l'intitulé exact du critère> »
- **ADR** : <ADR pertinents, ex. ADR-016 / ADR-024>
- **Acteurs** : <ex. Alice (membre), Bob (membre), Orga (admin)>
- **Préconditions / seed** : <ce qui doit exister avant — données `make seed`, rôles, occurrence…
  ce qui se fait via l'API (helper `seed.ts`), pas par clics>

## Étapes (business, numérotées)
1. <Alice ouvre … et fait …>
2. <…>
3. <Bob, dans son propre contexte, fait … (cross-user)>

## Attendus
- <résultat observable 1, ex. « Alice voit "Inscrit ✓" »>
- <résultat observable 2>
