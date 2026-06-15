import { expect, test } from "@playwright/test";

import { loginAs } from "../helpers/auth";

// Harness smoke: proves real GoTrue auth -> session in localStorage -> SPA boots authenticated ->
// POST /auth/sync -> /me renders the shell. Not anchored to a business criterion (infra check).
test("smoke: a logged-in user reaches the authenticated app shell", async ({ page, request }) => {
  const email = `e2e-smoke-${Date.now()}@newhere.io`;
  await loginAs(page, request, email);

  await page.goto("/app");

  await expect(page.getByRole("heading", { name: "NewHere" })).toBeVisible();
  await expect(page.getByText(email)).toBeVisible(); // /me resolved → authenticated
});
