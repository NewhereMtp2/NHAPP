# E2E (Playwright) — Markdown-driven journey layer (ADR-061)

Browser proof that the user stories work end-to-end (UI included), incl. cross-user flows. Supplements
— never replaces — the API stories in `backend/tests/stories/`. See `CONVENTIONS.md` (testability),
`scenarios/_TEMPLATE.md` (how to write a brief), `TRACEABILITY.md` (criteria ↔ test map).

## Layout
- `scenarios/*.md` — business briefs (the source of intent + client-facing proof). Not executed.
- `tests/*.spec.ts` — the runtime truth, generated from a `.md` by the LLM, run in CI.
- `helpers/` — `auth.ts` (real GoTrue login), `seed.ts` (API setup), `env.ts` (endpoints).
- `selectors.ts` — central `data-testid` map. `playwright.config.ts` — config.

## Run locally
Bring up the full dev stack first (separate terminals), then run the suite:
```bash
make up-full           # postgres + mailpit + GoTrue(:9999) + minio + qdrant
make seed              # migrations + seed data (Montpellier + events)
cd backend && .venv/bin/uvicorn app.main:app --reload   # API :8000  (AUTH_MODE=real for GoTrue tokens)
make front             # SPA :5273

# then, from frontend/ (node 20):
pnpm exec playwright install chromium   # once
pnpm e2e                                 # run journeys
pnpm e2e:report                          # open the HTML report (videos/traces)
```
Override endpoints in CI via `E2E_BASE_URL` / `E2E_API_URL` / `E2E_GOTRUE_URL`.

## Add a journey
1. Copy `scenarios/_TEMPLATE.md` → `scenarios/<role>-<goal>.md`, write the business steps.
2. Ask the LLM to generate `tests/<role>-<goal>.spec.ts` from it (liaison header to the `.md` + criterion).
3. Add a row to `TRACEABILITY.md`. Keep it a curated key journey, not per-feature.
