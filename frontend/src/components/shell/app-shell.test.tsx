import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { describe, expect, it, vi } from "vitest";

// useMe (via AccountMenu) would hit the network; stub it so the shell renders offline.
vi.mock("@/lib/api", () => ({
  apiFetch: vi.fn().mockRejectedValue(new Error("offline")),
  ApiError: class extends Error {},
}));

import { AppShell } from "@/components/shell/app-shell";
import { APP_NAV, PARTNER_NAV } from "@/components/shell/nav-config";
import { I18nProvider } from "@/i18n";
import { AuthProvider } from "@/providers/auth";

function renderShell(ui: React.ReactNode, at = "/app") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <I18nProvider>
      <QueryClientProvider client={client}>
        <AuthProvider>
          <MemoryRouter initialEntries={[at]}>
            <Routes>
              <Route path="/app/*" element={ui} />
              <Route path="/partner/*" element={ui} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>
    </I18nProvider>,
  );
}

describe("AppShell", () => {
  it("renders the app-root, title and the surface nav items", async () => {
    renderShell(<AppShell surface="app" title="NewHere" nav={APP_NAV} />);

    // findBy flushes AuthProvider's async session resolution (avoids act warnings).
    expect(await screen.findByTestId("app-root")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "NewHere" }),
    ).toBeInTheDocument();
    // bottom tab bar + top nav both render the labels (default locale fr)
    expect(screen.getAllByText("Découvrir").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Profil").length).toBeGreaterThan(0);
    // sign-out now lives inside the AccountMenu dropdown; the trigger is always present.
    expect(screen.getByTestId("account-menu")).toBeInTheDocument();
  });

  it("exposes a sidebar nav (no bottom bar) for non-app surfaces", async () => {
    renderShell(
      <AppShell
        surface="partner"
        title="NewHere — Partenaire"
        nav={PARTNER_NAV}
      />,
      "/partner",
    );

    expect(await screen.findByTestId("surface-nav")).toBeInTheDocument();
    // bottom-bar mobile nav belongs to the end-user surface only
    expect(screen.queryByTestId("surface-nav-mobile")).not.toBeInTheDocument();
    expect(screen.getAllByText("Événements").length).toBeGreaterThan(0);
  });
});
