# NewHere dev shortcuts. Backend uses the .venv in backend/; frontend needs Node 20 (nvm).
.PHONY: up up-full down migrate seed storage-init dev-admin mail backend-test backend-lint frontend-test ci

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

migrate:
	cd backend && .venv/bin/alembic upgrade head

seed: migrate
	cd backend && .venv/bin/python -m app.db.seed

backend-test:
	cd backend && .venv/bin/pytest -q

backend-lint:
	cd backend && .venv/bin/ruff check . && .venv/bin/ruff format --check . && .venv/bin/mypy app

frontend-test:
	cd frontend && pnpm test

ci:
	bash scripts/ci.sh
