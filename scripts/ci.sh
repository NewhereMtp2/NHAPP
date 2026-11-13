#!/usr/bin/env bash
# Local CI mirror: backend lint/typecheck/migrate/test + frontend typecheck/lint/test/build
# + secret scan. Requires Postgres up (infra/docker-compose.yml) and Node 20 (nvm) for the
# frontend. Run from the repo root: `bash scripts/ci.sh`.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$(pwd)"

# CI_VERBOSE=1 lists every test (pytest -v / vitest verbose) instead of the terse default.
if [ -n "${CI_VERBOSE:-}" ]; then
  PYTEST_FLAGS="-v"
  VITEST_CMD="pnpm exec vitest run --reporter=verbose"
else
  PYTEST_FLAGS="-q"
  VITEST_CMD="pnpm test"
fi

echo "== secret-scan =="
bash scripts/secret-scan.sh

echo "== backend =="
cd "$ROOT/backend"
source .venv/bin/activate
ruff check .
ruff format --check .
mypy app
alembic upgrade head
pytest $PYTEST_FLAGS
# Refresh the OpenAPI contract from the Pydantic schemas (no server/DB needed).
make -C "$ROOT" openapi

echo "== frontend =="
cd "$ROOT/frontend"
export NVM_DIR="$HOME/.nvm"
# shellcheck disable=SC1091
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh" && nvm use 20 >/dev/null
pnpm install --frozen-lockfile
# Drift guard: regenerate the shared TS types and fail if they (or the OpenAPI dump) are stale.
# Fix locally with `make types` + commit (ADR — OpenAPI codegen for shared back<->front types).
pnpm gen:api
git -C "$ROOT" diff --exit-code backend/openapi.json frontend/src/lib/api-types.ts
pnpm typecheck
pnpm typecheck:e2e   # Playwright harness types (no browser; the E2E run is a separate job, ADR-061)
pnpm lint
$VITEST_CMD
pnpm build

echo "== CI OK =="
