import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { RoleGate } from "@/components/role-gate";
import { AuthProvider } from "@/providers/auth";

describe("RoleGate", () => {
  it("blocks an anonymous visitor from a restricted surface", () => {
    render(
      <AuthProvider>
        <RoleGate allow={["admin"]}>
          <span>secret</span>
        </RoleGate>
      </AuthProvider>,
    );
    expect(screen.getByText("Accès restreint")).toBeInTheDocument();
    expect(screen.queryByText("secret")).not.toBeInTheDocument();
  });

  it("renders children when the role is allowed", () => {
    render(
      <AuthProvider>
        <RoleGate allow={["anonymous"]}>
          <span>public-content</span>
        </RoleGate>
      </AuthProvider>,
    );
    expect(screen.getByText("public-content")).toBeInTheDocument();
  });
});
