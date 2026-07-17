import type { Role } from "@/providers/auth";

/** Where a logged-in visitor belongs, by role (most privileged first). Shared by the home
 * redirect and the login/register success handlers so all three land the same way — a partner
 * goes to /partner, an admin to /admin, everyone else to the member app. */
export function homeTarget(roles: Role[]): string {
  if (roles.includes("admin") || roles.includes("super_admin")) return "/admin";
  if (roles.includes("partner_admin") || roles.includes("partner_member"))
    return "/partner";
  return "/app";
}
