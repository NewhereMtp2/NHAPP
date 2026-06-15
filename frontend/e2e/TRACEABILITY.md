# Traceability — acceptance criteria ↔ API story ↔ E2E journey (ADR-061)

The client-facing proof map. Three layers cover the specs:
- **`08-acceptance-tests.md`** — the ~60 acceptance criteria (the contract).
- **API stories** — `backend/tests/stories/` (`make stories-spec` prints each as a readable spec).
- **E2E journeys** — `frontend/e2e/` Playwright (browser proof; `pnpm e2e:report` → HTML + videos).

E2E is a **curated** layer (key journeys, incl. cross-user), not 1:1 with every criterion — the API
stories carry full coverage. Status: `✅ done` · `⏳ brief written, .ts deferred until UI stabilizes`.

| Criterion (08-acceptance-tests.md) | API story | E2E journey | Status |
|---|---|---|---|
| Subscription gate (402) → app unlocked on active subscription | `test_story_member_signs_up_pays_registers_and_checks_in` | `member-subscribes-and-unlocks` | ✅ |
| Register / check-in to an occurrence | `test_story_member_…_registers_and_checks_in` | _(deferred — needs `POST /dev/seed`)_ | ⏳ |
| Two opted-in attendees match; reciprocal intent → match; contact revealed | `test_matching_journey` · `test_match_reveals_contact_journey` | `match-after-event` | ⏳ |
| _(add a row per new journey)_ | | | |

> Harness smoke (`tests/smoke.spec.ts`) is an infra check (auth → shell), not tied to a criterion.
