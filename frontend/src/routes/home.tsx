import { useEffect } from "react";
import { Link, Navigate } from "react-router";

import { Button } from "@/components/ui/button";
import { useTranslation } from "@/i18n";
import { track } from "@/lib/analytics";
import { type Role, useAuth } from "@/providers/auth";

// Where a logged-in visitor lands from the home page, by role (most privileged first).
function homeTarget(roles: Role[]): string {
  if (roles.includes("admin") || roles.includes("super_admin")) return "/admin";
  if (roles.includes("partner_admin") || roles.includes("partner_member"))
    return "/partner";
  return "/app";
}

export default function Home() {
  const { t } = useTranslation();
  const { roles, loading } = useAuth();
  const authed = roles.length > 0 && !roles.includes("anonymous");

  useEffect(() => {
    if (!loading && !authed) track("home_viewed");
  }, [loading, authed]);

  // Wait for the session to resolve before deciding (avoids a landing flash, then redirect).
  if (loading) return <main className="min-h-screen" aria-busy="true" />;
  // Logged in → straight to the right surface by role.
  if (authed) return <Navigate to={homeTarget(roles)} replace />;

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-center justify-center gap-6 p-6 text-center">
      <h1 className="text-3xl font-bold tracking-tight">{t("app.name")}</h1>
      <p className="text-muted-foreground">{t("home.tagline")}</p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button asChild>
          <Link to="/login">Se connecter</Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/register">Créer un compte</Link>
        </Button>
        <Button asChild variant="ghost">
          <Link to="/app">{t("home.enter")}</Link>
        </Button>
      </div>
    </main>
  );
}
