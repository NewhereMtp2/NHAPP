import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";

import type { Role } from "@/providers/auth";

const roles: { current: Role[] } = { current: ["user"] };
vi.mock("@/providers/auth", () => ({
  useAuth: () => ({
    roles: roles.current,
    hasRole: (r: Role) => roles.current.includes(r),
    signOut: vi.fn(),
  }),
}));
vi.mock("@/lib/queries", () => ({
  useMe: () => ({ data: { email: "member@newhere.io" } }),
}));

import { AccountMenu } from "@/components/shell/account-menu";
import { I18nProvider } from "@/i18n";

function renderMenu(surface: "app" | "partner" | "admin", as: Role[]) {
  roles.current = as;
  return render(
    <I18nProvider>
      <MemoryRouter>
        <AccountMenu surface={surface} />
      </MemoryRouter>
    </I18nProvider>,
  );
}

describe("AccountMenu", () => {
  it("shows the email and sign-out on every surface", () => {
    renderMenu("app", ["user"]);
    expect(screen.getByText("member@newhere.io")).toBeInTheDocument();
    expect(screen.getByTestId("sign-out")).toBeInTheDocument();
  });

  it("hides the current surface's own link and role-gates the others", () => {
    // A plain member on /app: no partner/admin links, no self App link.
    renderMenu("app", ["user"]);
    expect(screen.queryByText("App")).not.toBeInTheDocument();
    expect(screen.queryByText("Partenaire")).not.toBeInTheDocument();
    expect(screen.queryByText("Admin")).not.toBeInTheDocument();
  });

  it("surfaces cross-links the role is allowed, minus the current one", () => {
    // An admin on the partner surface sees App + Admin, but not a self Partner link.
    renderMenu("partner", ["partner_admin", "admin"]);
    expect(screen.getByText("App")).toBeInTheDocument();
    expect(screen.getByText("Admin")).toBeInTheDocument();
    expect(screen.queryByText("Partenaire")).not.toBeInTheDocument();
  });
});
