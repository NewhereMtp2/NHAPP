import { describe, expect, it } from "vitest";

import { homeTarget, postLoginTarget } from "@/lib/nav";

describe("homeTarget", () => {
  it("routes each audience to its own surface, most privileged first", () => {
    expect(homeTarget(["super_admin", "user"])).toBe("/admin");
    expect(homeTarget(["admin"])).toBe("/admin");
    expect(homeTarget(["partner_admin"])).toBe("/partner");
    expect(homeTarget(["user"])).toBe("/app");
  });
});

describe("postLoginTarget", () => {
  it("sends an admin to the back-office even when RoleGate bounced them off /app", () => {
    // The reported bug: /app admits admins, so honouring ?next=/app landed them on the
    // member surface instead of /admin.
    expect(postLoginTarget("/app", ["admin"])).toBe("/admin");
    expect(postLoginTarget("/", ["super_admin"])).toBe("/admin");
    expect(postLoginTarget("/app/", ["admin"])).toBe("/admin");
  });

  it("falls back to the role home with no next", () => {
    expect(postLoginTarget(null, ["admin"])).toBe("/admin");
    expect(postLoginTarget("", ["user"])).toBe("/app");
  });

  it("honours a deliberate deep link", () => {
    expect(postLoginTarget("/app/events/concert", ["user"])).toBe(
      "/app/events/concert",
    );
    expect(postLoginTarget("/checkin?occ=1&code=abc", ["admin"])).toBe(
      "/checkin?occ=1&code=abc",
    );
    expect(postLoginTarget("/admin/moderation", ["super_admin"])).toBe(
      "/admin/moderation",
    );
  });

  it("keeps partner invitation acceptance reachable by a non-partner", () => {
    // /partner/accept lives outside the partner layout: the invitee is not a partner yet.
    expect(postLoginTarget("/partner/accept?token=t", ["user"])).toBe(
      "/partner/accept?token=t",
    );
  });

  it("drops a target the roles cannot use, instead of dead-ending on the gate", () => {
    expect(postLoginTarget("/admin/payments", ["user"])).toBe("/app");
    expect(postLoginTarget("/partner/offers", ["user"])).toBe("/app");
  });

  it("ignores a non-relative next (no off-site redirect)", () => {
    expect(postLoginTarget("https://evil.example/app", ["user"])).toBe("/app");
    expect(postLoginTarget("app/events", ["admin"])).toBe("/admin");
  });
});
