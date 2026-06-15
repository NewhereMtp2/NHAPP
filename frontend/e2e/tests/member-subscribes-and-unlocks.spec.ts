// scénario: ../scenarios/member-subscribes-and-unlocks.md
// critère: 08-acceptance-tests.md → "subscription gate (402) → app unlocked on active subscription"
// Generated from the .md brief (ADR-061). The .md is the business source; this .ts is the runtime
// truth — regenerate intentionally if the .md or the UI changes. Requires the seeded dev stack.
import { expect, test } from "@playwright/test";

import { loginAs } from "../helpers/auth";

test("a member subscribes and unlocks the app", async ({ page, request }) => {
  const email = `e2e-member-${Date.now()}@newhere.io`;
  await loginAs(page, request, email);

  // 1-2. Brand-new member → the app is gated (ADR-016).
  await page.goto("/app");
  await expect(page.getByText(/Abonnement requis/i)).toBeVisible();

  // 3. Activate the test monthly subscription → the gate clears and member sections appear.
  await page.getByRole("button", { name: /Mensuel/i }).click();
  await expect(page.getByText(/Abonnement requis/i)).toBeHidden();
  await expect(page.getByRole("heading", { name: "Événements" })).toBeVisible();
});
