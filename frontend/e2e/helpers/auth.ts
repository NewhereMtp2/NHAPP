import type { APIRequestContext, Page } from "@playwright/test";

import { AUTH_STORAGE_KEY, E2E_PASSWORD, GOTRUE_URL } from "./env";

interface GoTrueSession {
  access_token: string;
  refresh_token: string;
  expires_in?: number;
  expires_at?: number;
  token_type?: string;
  user?: unknown;
}

/** Get a REAL GoTrue session for `email` (signup is idempotent; GoTrue auto-confirms in dev, so no
 *  email step). Exercising the true auth path keeps E2E faithful and independent of the login UI. */
export async function goTrueSession(
  request: APIRequestContext,
  email: string,
  password = E2E_PASSWORD,
): Promise<GoTrueSession> {
  // A 4xx here just means the account already exists — we only need it to exist.
  await request.post(`${GOTRUE_URL}/signup`, { data: { email, password } }).catch(() => undefined);
  const res = await request.post(`${GOTRUE_URL}/token?grant_type=password`, {
    data: { email, password },
  });
  if (!res.ok()) {
    throw new Error(`GoTrue password grant failed for ${email}: ${res.status()} ${await res.text()}`);
  }
  return (await res.json()) as GoTrueSession;
}

/** Seed a real GoTrue session into the page's localStorage so the SPA boots authenticated; it then
 *  calls POST /auth/sync itself. For cross-user flows, use one browser context per actor. */
export async function loginAs(
  page: Page,
  request: APIRequestContext,
  email: string,
  password = E2E_PASSWORD,
): Promise<void> {
  const session = await goTrueSession(request, email, password);
  const now = Math.floor(Date.now() / 1000);
  const stored = { expires_at: now + (session.expires_in ?? 3600), ...session };
  await page.addInitScript(
    (kv: string[]) => window.localStorage.setItem(kv[0], kv[1]),
    [AUTH_STORAGE_KEY, JSON.stringify(stored)],
  );
}
