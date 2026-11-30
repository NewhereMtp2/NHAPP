import { useEffect } from "react";
import { Link, Navigate } from "react-router";

import { LanguageSwitcher } from "@/components/i18n/language-switcher";
import { SiteFooter } from "@/components/shell/site-footer";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/i18n";
import { track } from "@/lib/analytics";
import { homeTarget } from "@/lib/nav";
import { useAuth } from "@/providers/auth";

// Beta landing (ADR-090): the New Here logo centred, one big call to join the beta testers, in
// the look of the public site newhere.fr. The language picked here pre-fills the sign-up's
// language step; once signed in, the language only changes from the profile.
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
    <div className="flex min-h-screen flex-col bg-secondary">
      <div className="flex justify-end p-4">
        <LanguageSwitcher />
      </div>
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center gap-6 px-4 pb-12 text-center">
        <img
          src="/logo-newhere.png"
          alt="New Here"
          width={391}
          height={259}
          className="h-auto w-48 sm:w-60"
        />
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-ink">
          {t("beta.home.eyebrow")}
        </p>
        <h1 className="font-serif text-4xl leading-tight text-foreground sm:text-5xl">
          {t("beta.home.title")}
        </h1>
        <p className="max-w-xl text-base text-muted-foreground sm:text-lg">
          {t("beta.home.sub")}
        </p>
        <div className="flex w-full flex-col items-center justify-center gap-3 sm:w-auto sm:flex-row">
          <Button asChild size="lg" className="w-full rounded-full sm:w-auto">
            <Link to="/register">{t("beta.home.join")}</Link>
          </Button>
          <Button
            asChild
            size="lg"
            variant="outline"
            className="w-full rounded-full sm:w-auto"
          >
            <Link to="/login">{t("beta.home.signin")}</Link>
          </Button>
        </div>
        <ul className="flex flex-wrap justify-center gap-2 text-sm">
          {(["beta.home.b1", "beta.home.b2", "beta.home.b3"] as const).map(
            (k) => (
              <li
                key={k}
                className="rounded-full bg-card px-3 py-1 font-medium text-accent-foreground shadow-sm"
              >
                {t(k)}
              </li>
            ),
          )}
        </ul>
      </main>
      <SiteFooter />
    </div>
  );
}
