import { type RouteConfig, index, route } from "@react-router/dev/routes";

// One React app, role-gated surfaces lazy-loaded per audience (ADR-037). In framework
// mode each route module is code-split automatically; the role split is for bundle size,
// security is enforced server-side.
export default [
  index("routes/home.tsx"),
  route("login", "routes/login.tsx"),
  route("register", "routes/register.tsx"),
  route("join", "routes/join.tsx"),
  route("auth/callback", "routes/auth-callback.tsx"),
  route("activate", "routes/activate.tsx"), // porte B B-4 (ADR-093)
  route("unsubscribe", "routes/unsubscribe.tsx"), // M6 opt-out (ADR-096)
  route("forgot-password", "routes/forgot-password.tsx"),
  route("reset-password", "routes/reset-password.tsx"),
  route("checkin", "routes/checkin-scan.tsx"),
  route("occurrence/:occurrenceId/checkin", "routes/checkin-manage.tsx"),
  // Public embeddable surface (ADR-017/077), rendered inside the corporate-site iframes: two
  // browsable lists + the per-event registration widget. No AppShell, no session.
  route("public/events", "routes/public-events.tsx"),
  route("public/offers", "routes/public-offers.tsx"),
  route("public/events/:slug", "routes/public-event.tsx"),
  route("partner/accept", "routes/partner-accept.tsx"),
  route("match", "routes/match-landing.tsx"),
  route("styleguide", "routes/styleguide.tsx"), // temp design preview (ADR-063)
  // End-user: nested layout route + thin child routes (ADR-062). The layout holds the
  // subscription gate (402, ADR-016); APP_NAV drives the bottom tab bar / top nav.
  route("app", "routes/app/layout.tsx", [
    index("routes/app/discover.tsx"),
    route("events/:slug", "routes/app/event-detail.tsx"),
    route("registrations", "routes/app/registrations.tsx"),
    route("connections", "routes/app/connections.tsx"),
    route("match/:occurrenceId", "routes/app/match.tsx"),
    route("offers", "routes/app/offers.tsx"),
    route("profile", "routes/app/profile.tsx"),
    route("onboarding", "routes/app/onboarding.tsx"),
    route("partners/:id", "routes/app/partner-show.tsx"),
    route("newhere", "routes/app/newhere.tsx"),
    route("users/:id", "routes/app/user-show.tsx"),
  ]),
  // Partner: nested layout route + thin child routes (ADR-062). The layout resolves the
  // partner context and shares it via Outlet context.
  route("partner", "routes/partner/layout.tsx", [
    index("routes/partner/dashboard.tsx"),
    route("create", "routes/partner/create.tsx"),
    route("exports", "routes/partner/exports.tsx"),
    route("payments", "routes/partner/payments.tsx"),
    route("events", "routes/partner/events.tsx"),
    route("offers", "routes/partner/offers.tsx"),
    route("coupons", "routes/partner/coupons.tsx"),
    route("partnership", "routes/partner/partnership.tsx"),
    route("profile", "routes/partner/profile.tsx"),
  ]),
  // Backoffice: nested layout route + thin child routes (ADR-062). The layout renders the
  // shared AppShell; ADMIN_NAV drives the sidebar.
  route("admin", "routes/admin/layout.tsx", [
    index("routes/admin/dashboard.tsx"),
    route("create", "routes/admin/create.tsx"),
    route("exports", "routes/admin/exports.tsx"),
    route("legal", "routes/admin/legal.tsx"),
    route("payments", "routes/admin/payments.tsx"),
    route("matching", "routes/admin/matching.tsx"),
    route("members", "routes/admin/members.tsx"),
    route("audit", "routes/admin/audit.tsx"),
    route("events", "routes/admin/events.tsx"),
    route("events/:slug", "routes/admin/event-detail.tsx"),
    route("offers", "routes/admin/offers.tsx"),
    route("partners", "routes/admin/partners.tsx"),
    route("recommendations", "routes/admin/recommendations.tsx"),
    route("sources", "routes/admin/sources.tsx"),
    route("scraping", "routes/admin/scraping.tsx"),
    route("moderation", "routes/admin/moderation.tsx"),
  ]),
] satisfies RouteConfig;
