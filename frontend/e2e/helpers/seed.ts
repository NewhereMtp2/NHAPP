import type { APIRequestContext } from "@playwright/test";

import { goTrueSession } from "./auth";
import { API_URL, E2E_PASSWORD } from "./env";

// Setup helpers: drive expensive preconditions through the API (not UI clicks), so a test's *clicks*
// only cover the journey under assertion. Seeded reference data (Montpellier + events) comes from
// `make seed`. Richer cross-user / role-gated seeding (grant roles, create occurrences, force
// attendance) will land via a stub-only `POST /dev/seed` endpoint when those journeys are written
// (ADR-061, deferred) — keep that orchestration here, behind one call.

/** A GoTrue access token for `email`, usable as `Authorization: Bearer` against the backend. */
export async function memberToken(
  request: APIRequestContext,
  email: string,
  password = E2E_PASSWORD,
): Promise<string> {
  return (await goTrueSession(request, email, password)).access_token;
}

/** Authenticated backend call mirroring the SPA's headers (X-API-Version, ADR-034). */
export function api(
  request: APIRequestContext,
  token: string,
  path: string,
  init: { method?: string; data?: unknown } = {},
) {
  return request.fetch(`${API_URL}${path}`, {
    method: init.method ?? "GET",
    headers: { Authorization: `Bearer ${token}`, "X-API-Version": "1" },
    ...(init.data !== undefined ? { data: init.data } : {}),
  });
}
