# NewHere dev shortcuts. Backend uses the .venv in backend/; frontend needs Node 20 (nvm).
# Use bash (nvm.sh is bash/zsh only) and run each frontend recipe in ONE shell so `nvm use`
# stays in effect for the command that follows (no subshell).
SHELL := bash
.PHONY: up up-full down reset migrate seed storage-init dev-admin mail \
	dev-partner front front-install backend-test stories stories-spec backend-lint \
	frontend-test test-verbose ci openapi types types-watch ingest-live stripe-prices toolbox

up:
	docker compose -f infra/docker-compose.yml up -d postgres

up-full:
	docker compose -f infra/docker-compose.yml up -d postgres mailpit auth minio qdrant

up-ml:  # BGE-M3 + reranker via TEI (ADR-052); heavy first pull. Use with INTEGRATIONS_MODE=real.
	# --force-recreate: re-attach to the current network if a prior `down` removed the old one
	# (avoids "network ... not found"); models stay cached in the teicache volume (no re-download).
	docker compose -f infra/docker-compose.yml --profile ml up -d --force-recreate tei-embeddings tei-reranker

mail:
	@echo "Mailpit inbox: http://localhost:8025"

# Interactive, env-aware ops toolbox (logs, ps, restart, redeploy, re-seed, SSH…).
# Prompts for the environment, or pass one: `make toolbox ENV=staging`.
toolbox:
	@ENV="$(ENV)" bash scripts/toolbox.sh

down:
	docker compose -f infra/docker-compose.yml down

# Full reset to zero: wipe all volumes (Postgres incl. GoTrue users/tokens, MinIO, Qdrant),
# recreate the stack, re-run migrations + seed + bucket. Destroys all local dev data.
reset:
	docker compose -f infra/docker-compose.yml down -v
	docker compose -f infra/docker-compose.yml up -d postgres mailpit auth minio qdrant
	@echo "waiting for postgres..."
	@until docker compose -f infra/docker-compose.yml exec -T postgres pg_isready -U newhere >/dev/null 2>&1; do sleep 1; done
	@sleep 2
	$(MAKE) seed storage-init
	@echo "reset done — fresh DB, no users/tokens. Register a new account at http://localhost:5273/register"

storage-init:
	cd backend && .venv/bin/python -c "from app.providers.storage import MinioStorageProvider; MinioStorageProvider().ensure_bucket(); print('bucket ready')"

# Grant NewHere admin to a (logged-in once) GoTrue user: make dev-admin EMAIL=admin@newhere.io
dev-admin:
	cd backend && .venv/bin/python -m app.db.dev_grant $(EMAIL) super_admin

# Make a (logged-in once) GoTrue user a partner_admin: make dev-partner EMAIL=partner@example.com
dev-partner:
	cd backend && .venv/bin/python -m app.db.dev_partner $(EMAIL)

migrate:
	cd backend && .venv/bin/alembic upgrade head

seed: migrate
	cd backend && .venv/bin/python -m app.db.seed

# Exhaustive DEMO data: login-able accounts (GoTrue, password "coucou") + every DB state
# typology (partners/users/subs/events/registrations/matches/offers/promos/moderation…).
# Needs the stack up (make up-full) + migrate. See DEMO.md for the accounts & their states.
seed-demo: migrate
	cd backend && .venv/bin/python -m app.db.seed_demo

# Re-runnable demo data for the matching UX (ADR-024): yy@yy.com gets co-attendees + reciprocal
# matches so /app/match/<occ> and /app/connections are populated. Override with TARGET_EMAIL=...
seed-match-demo:
	cd backend && .venv/bin/python -m app.db.seed_match_demo

# Idempotent: create/reuse the Stripe subscription Prices, print ids for backend/.env (ADR-066).
stripe-prices:
	cd backend && .venv/bin/python -m app.cli.setup_stripe

backend-test:
	cd backend && .venv/bin/pytest -q

stories:
	cd backend && .venv/bin/pytest -m story -q

# Live ingestion check (network): fetch the latest events from the real Opendatasoft source and
# print the mapped candidates. Opt-in (RUN_LIVE=1); never part of CI (the `live` marker self-skips).
ingest-live:
	cd backend && RUN_LIVE=1 .venv/bin/pytest -m live -q -s

# Same stories, but printed as readable spec lines (each test's French user-story docstring,
# via pytest-pspec). For humans; `make stories`/`make ci` stay terse.
stories-spec:
	cd backend && .venv/bin/pytest -m story --pspec

backend-lint:
	cd backend && .venv/bin/ruff check . && .venv/bin/ruff format --check . && .venv/bin/mypy app

# Detailed run: every backend test node id (story docstrings are the user stories) + every
# frontend test name. Use to see exactly what's covered. `make ci` stays terse (CI_VERBOSE=1 to verbose it).
test-verbose:
	cd backend && .venv/bin/pytest -v
	. $$HOME/.nvm/nvm.sh && nvm use 20 && cd frontend && pnpm exec vitest run --reporter=verbose

front-install:
	. $$HOME/.nvm/nvm.sh && nvm use 20 && cd frontend && pnpm install

front:
	. $$HOME/.nvm/nvm.sh && nvm use 20 && cd frontend && pnpm dev

frontend-test:
	. $$HOME/.nvm/nvm.sh && nvm use 20 && cd frontend && pnpm test

ci:
	bash scripts/ci.sh

# Shared types back<->front: dump FastAPI's OpenAPI (no server/DB needed) then generate TS types.
# Source of truth = Pydantic schemas. Regenerate after any API contract change (CI guards drift).
openapi:
	cd backend && .venv/bin/python -c "import json; from app.main import app; open('openapi.json','w').write(json.dumps(app.openapi(), indent=2) + '\n')"

types: openapi
	. $$HOME/.nvm/nvm.sh && nvm use 20 && cd frontend && pnpm gen:api

# Optional dev convenience: regenerate types on every schema/route save (needs `watchexec`).
types-watch:
	watchexec -w backend/app/schemas -w backend/app/api/routes -e py -- $(MAKE) types
