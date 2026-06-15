import { defineConfig, devices } from "@playwright/test";

// Browser E2E "journey" layer (ADR-061). The full dev stack must be running:
//   make up-full && make seed && (backend uvicorn :8000) && make front  (SPA :5273)
// Run:  pnpm e2e         (from frontend/)      Report:  pnpm e2e:report
// baseURL/API/GoTrue are overridable via E2E_* env vars for CI.
export default defineConfig({
  testDir: "./tests",
  outputDir: "./test-results",
  fullyParallel: false, // journeys mutate shared seeded data; keep deterministic order
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:5273",
    trace: "on-first-retry",
    video: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
