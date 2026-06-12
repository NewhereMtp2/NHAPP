# NewHere backend (FastAPI). Single-stage slim image; deps are wheels (psycopg[binary],
# mrml), so no build toolchain needed. Runs `alembic upgrade head` then uvicorn on boot
# (idempotent migrations; single-instance MVP — ADR-021). Config comes from env (ADR-033).
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1

# uv for fast, reproducible installs (same tool as local dev).
COPY --from=ghcr.io/astral-sh/uv:0.5.11 /uv /bin/uv

WORKDIR /app

# Install the app + its runtime deps. The `app` package (incl. app/templates/email/*.mjml)
# is wheel-packaged by hatchling; alembic/ stays alongside for the migration step.
COPY pyproject.toml ./
COPY app ./app
RUN uv pip install --system .

COPY alembic ./alembic
COPY alembic.ini ./

EXPOSE 8000

# alembic.ini's env.py imports `app` (installed) for Base + settings.database_url.
CMD ["sh", "-c", "alembic upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 2"]
