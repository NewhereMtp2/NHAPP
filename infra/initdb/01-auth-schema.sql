-- Bootstrap for self-hosted GoTrue (supabase/auth) (ADR-039). Runs only on first Postgres
-- init (empty data dir). For an existing volume, run these once manually:
--   docker exec newhere-postgres psql -U newhere -d newhere -f - <<'SQL' ... SQL

-- Schema GoTrue owns.
CREATE SCHEMA IF NOT EXISTS auth;

-- supabase/auth >= v2.157 migrations GRANT on auth tables to a `postgres` role; create it.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'postgres') THEN
    CREATE ROLE postgres SUPERUSER LOGIN PASSWORD 'postgres';
  END IF;
END
$$;
