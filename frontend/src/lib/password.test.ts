import { describe, expect, it } from "vitest";

import { missingPasswordRules } from "@/lib/password";

describe("missingPasswordRules (ADR-112)", () => {
  it("accepts 12 characters mixing the four kinds", () => {
    expect(missingPasswordRules("Montpellier#34")).toEqual([]);
  });

  it("names each missing rule", () => {
    expect(missingPasswordRules("Soleil#34")).toEqual([
      "auth.password.needLength",
    ]);
    expect(missingPasswordRules("montpellier-34")).toEqual([
      "auth.password.needUpper",
    ]);
    expect(missingPasswordRules("MONTPELLIER-34")).toEqual([
      "auth.password.needLower",
    ]);
    expect(missingPasswordRules("Montpellier-Sud")).toEqual([
      "auth.password.needDigit",
    ]);
    expect(missingPasswordRules("Montpellier3400")).toEqual([
      "auth.password.needSpecial",
    ]);
  });
});
