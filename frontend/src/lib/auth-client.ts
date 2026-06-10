import { GoTrueClient } from "@supabase/auth-js";

// Self-hosted GoTrue client (ADR-039). Points at our own auth service, no Supabase.
const GOTRUE_URL = import.meta.env.VITE_GOTRUE_URL ?? "http://localhost:9999";

export const authClient = new GoTrueClient({
  url: GOTRUE_URL,
  autoRefreshToken: true,
  persistSession: true,
  storageKey: "newhere-auth",
});

/** Current access token (JWT) if a session exists, else null. */
export async function currentAccessToken(): Promise<string | null> {
  const { data } = await authClient.getSession();
  return data.session?.access_token ?? null;
}
