#!/usr/bin/env bash
# Local CI mirror: backend lint/typecheck/migrate/test + frontend typecheck/lint/test/build
# + secret scan. Requires Postgres up (infra/docker-compose.yml) and Node 20 (nvm) for the
# frontend. Run from the repo root: `bash scripts/ci.sh`.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$(pwd)"

echo "== secret-scan =="
bash scripts/secret-scan.sh

echo "== backend =="
cd "$ROOT/backend"
source .venv/bin/activate
ruff check .
ruff format --check .
mypy app
alembic upgrade head
pytest -q

echo "== frontend =="
cd "$ROOT/frontend"
export NVM_DIR="$HOME/.nvm"
# shellcheck disable=SC1091
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh" && nvm use 20 >/dev/null
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm test
pnpm build

echo "== CI OK =="
