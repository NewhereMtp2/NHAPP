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
  it("blocks an anonymous visitor from a restricted surface", () => {
    render(wrap(<RoleGate allow={["admin"]}>
      <span>secret</span>
    </RoleGate>));
    expect(screen.getByText("Accès restreint")).toBeInTheDocument();
    expect(screen.queryByText("secret")).not.toBeInTheDocument();
  });

  it("renders children when the role is allowed", () => {
    render(wrap(<RoleGate allow={["anonymous"]}>
      <span>public-content</span>
    </RoleGate>));
    expect(screen.getByText("public-content")).toBeInTheDocument();
  });
});
