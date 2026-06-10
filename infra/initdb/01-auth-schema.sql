-- Pre-create the schema GoTrue (supabase/auth) owns (ADR-039). Runs only on first
-- Postgres init (empty data dir). For an existing volume, run once manually:
--   docker exec newhere-postgres psql -U newhere -d newhere -c "CREATE SCHEMA IF NOT EXISTS auth;"
CREATE SCHEMA IF NOT EXISTS auth;
