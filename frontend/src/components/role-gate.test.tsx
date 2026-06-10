import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { RoleGate } from "@/components/role-gate";
import { I18nProvider } from "@/i18n";
import { AuthProvider } from "@/providers/auth";

function wrap(children: React.ReactNode) {
  return (
    <I18nProvider>
      <AuthProvider>{children}</AuthProvider>
    </I18nProvider>
  );
}

describe("RoleGate", () => {
  // RoleGate shows a neutral placeholder until the session resolves (loading), then gates on
  // roles — so these assertions await the resolved state via findBy*.
  it("blocks an anonymous visitor from a restricted surface", async () => {
    render(
      wrap(
        <RoleGate allow={["admin"]}>
          <span>secret</span>
        </RoleGate>,
      ),
    );
    expect(await screen.findByText("Accès restreint")).toBeInTheDocument();
    expect(screen.queryByText("secret")).not.toBeInTheDocument();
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
