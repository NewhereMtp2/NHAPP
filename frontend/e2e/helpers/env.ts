// Endpoints for the E2E stack (overridable in CI). Defaults = local dev ports (see Makefile).
export const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:5273"; // SPA (Vite)
export const API_URL = process.env.E2E_API_URL ?? "http://localhost:8000"; // FastAPI
export const GOTRUE_URL = process.env.E2E_GOTRUE_URL ?? "http://localhost:9999"; // self-hosted GoTrue

// @supabase/auth-js persists the session under this localStorage key (see src/lib/auth-client.ts).
export const AUTH_STORAGE_KEY = "newhere-auth";

// Deterministic password for E2E accounts (GoTrue auto-confirms in dev — no email step).
export const E2E_PASSWORD = process.env.E2E_PASSWORD ?? "E2e-Passw0rd!";
