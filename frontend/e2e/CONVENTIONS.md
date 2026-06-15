# E2E testability conventions (ADR-061)

The single thing that must be honoured **while building the UIs** so the Playwright "journey" layer
stays robust and the Markdown scenarios stay business-level.

## Selectors
- Add **`data-testid`** to **key interactive elements** as you build each screen (during the
  design-system / shadcn work). Retrofitting later is the expensive part.
- Naming: **`domaine-element`** (e.g. `checkout-pay`, `event-register`, `match-intent-friend`,
  `offer-redeem`). Register every id in `e2e/selectors.ts` (one source of truth).
- What deserves a testid: action buttons, form fields, error/empty states, and **list items** that a
  test must target unambiguously (e.g. an event card → `data-testid="event-card"` on the row).
- For everything else, prefer **`getByRole` / `getByLabel`** — shadcn/Radix expose good ARIA roles, so
  buttons, dialogs, tabs, inputs are reachable without testids.
- **Never** put CSS/testid details in a scenario `.md` — it stays business ("clicks *Acheter*"); the
  `.ts` maps intent → DOM via `selectors.ts`.

## Auth & setup in tests
- Log in via the **real GoTrue** dev path (`helpers/auth.ts:loginAs`) — auto-confirm, no email step.
- Cross-user flows: **one browser context per actor** (Alice, Bob, Orga).
- Drive expensive preconditions (roles, events, occurrences, attendance) **via the API**
  (`helpers/seed.ts`), not UI clicks — only the journey under assertion goes through the UI.

## Authoring a new journey (the .md → .ts workflow)
1. Write `scenarios/<role>-<goal>.md` from `_TEMPLATE.md` (business steps, linked criterion).
2. The LLM generates `tests/<role>-<goal>.spec.ts` with a liaison header (`// scénario: … // critère: …`).
3. The committed `.ts` is the runtime truth (CI). Regenerate it **intentionally** when the `.md` or the
   UI changes — not on every run (avoids non-deterministic selectors/waits).
4. Keep it a **curated key journey**, not per-feature (per-feature coverage lives in the API stories).
