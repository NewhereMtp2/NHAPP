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

/** Bare entry points of each audience surface. Landing on one of these while anonymous is how
 * RoleGate bounces a visitor to /login?next=… — it says nothing about where that visitor
 * actually belongs, so the role decides instead. Anything deeper is a deliberate destination. */
const SURFACE_ROOTS = new Set(["", "/", "/app", "/admin", "/partner"]);

/** Who each surface admits — mirrors the `allow` prop of the layouts' RoleGate. */
const SURFACE_ROLES: { prefix: string; allow: Role[] }[] = [
  { prefix: "/admin", allow: ["admin", "super_admin"] },
  {
    prefix: "/partner",
    allow: ["partner_admin", "partner_member", "admin", "super_admin"],
  },
  { prefix: "/app", allow: ["user", "admin", "super_admin"] },
];

/** Routes that live *outside* the surface layouts despite sharing their path prefix, so the
 * role table above must not apply: partner invitation acceptance is reached by someone who is
 * not a partner yet (that is the whole point). */
const PREFIX_EXEMPT = ["/partner/accept"];

/** Where to land after a successful login/registration, honouring `?next` only when it is a
 * genuine destination.
 *
 * `next` is dropped when it is a bare surface root: RoleGate sets it from wherever the visitor
 * happened to be bounced (`/app` for a bookmark or the home "enter" button), and `/app` admits
 * admins too — so an admin logging in that way silently landed on the member surface instead of
 * the back-office. It is also dropped when the roles cannot use the target at all, which would
 * otherwise dead-end on the "restricted access" screen. Deep links (a match email, a check-in
 * QR, an invitation) keep working: they are neither roots nor forbidden. */
export function postLoginTarget(next: string | null, roles: Role[]): string {
  const home = homeTarget(roles);
  if (!next || !next.startsWith("/")) return home;
  const path = next.split(/[?#]/)[0].replace(/\/+$/, "");
  if (SURFACE_ROOTS.has(path)) return home;
  if (PREFIX_EXEMPT.some((p) => path === p || path.startsWith(`${p}/`)))
    return next;
  const surface = SURFACE_ROLES.find(
    (s) => path === s.prefix || path.startsWith(`${s.prefix}/`),
  );
  if (surface && !roles.some((r) => surface.allow.includes(r))) return home;
  return next;
}
