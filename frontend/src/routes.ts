import { type RouteConfig, index, route } from "@react-router/dev/routes";

// One React app, role-gated surfaces lazy-loaded per audience (ADR-037). In framework
// mode each route module is code-split automatically; the role split is for bundle size,
// security is enforced server-side.
export default [
  index("routes/home.tsx"),
  route("login", "routes/login.tsx"),
  route("register", "routes/register.tsx"),
  route("checkin", "routes/checkin-scan.tsx"),
  route("occurrence/:occurrenceId/checkin", "routes/checkin-manage.tsx"),
  route("public/events/:slug", "routes/public-event.tsx"),
  route("partner/accept", "routes/partner-accept.tsx"),
  route("match", "routes/match-landing.tsx"),
  route("styleguide", "routes/styleguide.tsx"), // temp design preview (ADR-063)
  route("app/*", "routes/app.tsx"),
  route("partner/*", "routes/partner.tsx"),
  route("admin/*", "routes/admin.tsx"),
] satisfies RouteConfig;
