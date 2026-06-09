# NewHere dev shortcuts. Backend uses the .venv in backend/; frontend needs Node 20 (nvm).
.PHONY: up down migrate seed backend-test backend-lint frontend-test ci

up:
	docker compose -f infra/docker-compose.yml up -d postgres

down:
	docker compose -f infra/docker-compose.yml down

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
