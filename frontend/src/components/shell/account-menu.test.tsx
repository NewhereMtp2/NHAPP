import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

async function openMenu(surface: "app" | "partner" | "admin", as: Role[]) {
  roles.current = as;
  render(
    <I18nProvider>
      <MemoryRouter>
        <AccountMenu surface={surface} />
      </MemoryRouter>
    </I18nProvider>,
  );
  await userEvent.click(screen.getByTestId("account-menu"));
}

describe("AccountMenu", () => {
  it("opens from the avatar trigger and shows the email + sign-out", async () => {
    await openMenu("app", ["user"]);
    expect(await screen.findByText("member@newhere.io")).toBeInTheDocument();
    expect(screen.getByTestId("sign-out")).toBeInTheDocument();
  });

  it("hides the current surface's own link and role-gates the others", async () => {
    // A plain member on /app: no partner/admin links, no self App link.
    await openMenu("app", ["user"]);
    await screen.findByTestId("sign-out");
    expect(screen.queryByText("App")).not.toBeInTheDocument();
    expect(screen.queryByText("Partenaire")).not.toBeInTheDocument();
    expect(screen.queryByText("Admin")).not.toBeInTheDocument();
  });

  it("surfaces cross-links the role is allowed, minus the current one", async () => {
    // An admin on the partner surface sees App + Admin, but not a self Partner link.
    await openMenu("partner", ["partner_admin", "admin"]);
    expect(await screen.findByText("App")).toBeInTheDocument();
    expect(screen.getByText("Admin")).toBeInTheDocument();
    expect(screen.queryByText("Partenaire")).not.toBeInTheDocument();
  });
});
