import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { describe, expect, it } from "vitest";

import { RoleGate } from "@/components/role-gate";
import { I18nProvider } from "@/i18n";
import { AuthProvider } from "@/providers/auth";

// Renders the gate at /admin with a stub /login route, so an anonymous redirect is observable.
function wrap(children: React.ReactNode) {
  return (
    <I18nProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={["/admin"]}>
          <Routes>
            <Route path="/admin" element={children} />
            <Route path="/login" element={<span>login-page</span>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </I18nProvider>
  );
}

describe("RoleGate", () => {
  // The gate shows a neutral placeholder until the session resolves (loading); these assertions
  // await the resolved state via findBy*.
  it("redirects an anonymous visitor to login instead of a dead end", async () => {
    render(
      wrap(
        <RoleGate allow={["admin"]}>
          <span>secret</span>
        </RoleGate>,
      ),
    );
    expect(await screen.findByText("login-page")).toBeInTheDocument();
    expect(screen.queryByText("secret")).not.toBeInTheDocument();
    expect(screen.queryByText("Accès restreint")).not.toBeInTheDocument();
  });

  it("renders children when the role is allowed", async () => {
    render(
      wrap(
        <RoleGate allow={["anonymous"]}>
          <span>public-content</span>
        </RoleGate>,
      ),
    );
    expect(await screen.findByText("public-content")).toBeInTheDocument();
  });
});
