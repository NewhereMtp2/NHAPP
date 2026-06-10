# NewHere dev shortcuts. Backend uses the .venv in backend/; frontend needs Node 20 (nvm).
# Use bash (nvm.sh is bash/zsh only) and run each frontend recipe in ONE shell so `nvm use`
# stays in effect for the command that follows (no subshell).
SHELL := bash
.PHONY: up up-full down migrate seed storage-init dev-admin mail \
	dev-partner front front-install backend-test stories backend-lint frontend-test ci

up:
	docker compose -f infra/docker-compose.yml up -d postgres

up-full:
	docker compose -f infra/docker-compose.yml up -d postgres mailpit auth minio qdrant

mail:
	@echo "Mailpit inbox: http://localhost:8025"

down:
	docker compose -f infra/docker-compose.yml down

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

backend-test:
	cd backend && .venv/bin/pytest -q

stories:
	cd backend && .venv/bin/pytest -m story -q

backend-lint:
	cd backend && .venv/bin/ruff check . && .venv/bin/ruff format --check . && .venv/bin/mypy app

front-install:
	. $$HOME/.nvm/nvm.sh && nvm use 20 && cd frontend && pnpm install

front:
	. $$HOME/.nvm/nvm.sh && nvm use 20 && cd frontend && pnpm dev

frontend-test:
	. $$HOME/.nvm/nvm.sh && nvm use 20 && cd frontend && pnpm test

ci:
	bash scripts/ci.sh
