# Deux participants matchent après un événement (cross-user)

> ⏳ **Brief différé** — à générer en `.spec.ts` quand l'UI de check-in + matching est stabilisée
> (ADR-061). Décrit ici dès maintenant pour figer l'intention business et la chorégraphie cross-user.
> Couvert au niveau API par `test_story_*` de `tests/stories/test_matching_journey.py` +
> `test_match_reveals_contact_journey.py`.

- **Critère lié** : `08-acceptance-tests.md` → matching (« two attendees who opted in see each other »,
  « reciprocal intent creates a match », « a match reveals the agreed contact channels »).
- **ADR** : ADR-024 (matching post-event, participant-first, révélation des coordonnées).
- **Acteurs** : Alice (membre), Bob (membre), Orga (admin/partenaire) — **un browser context par
  acteur** (Playwright).
- **Préconditions / seed** (via API, helper `seed.ts` — idéalement un `POST /dev/seed` stub) :
  Alice et Bob abonnés ; une occurrence publiée ; les deux **inscrits avec opt-in matching** ; les deux
  marqués **présents** (`attended`) — le check-in/présence est piloté par l'API, pas par un vrai QR.

## Étapes (business)
1. Alice ouvre `/app`, repère l'événement où elle était présente, ouvre le panneau « Rencontres ».
2. Alice voit Bob dans la liste des participants matchables et exprime une intention « Ami ».
3. Bob (son propre contexte) ouvre « Rencontres » et exprime « Ami » envers Alice → match réciproque.
4. Les deux consultent « Mes connexions ».

## Attendus
- Avant réciprocité : état « Demande envoyée » côté Alice.
- Après réciprocité : un match apparaît dans « Mes connexions » des deux côtés.
- Les **coordonnées** convenues (selon `social_visibility`) sont révélées à chacun.
