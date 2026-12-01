import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";

import { AuthLayout } from "@/components/auth/auth-layout";
import { ConsentForm } from "@/components/auth/passwordless";
import { flushBetaAnswers } from "@/components/beta/pending-signup";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/i18n";
import { authClient } from "@/lib/auth-client";
import { homeTarget } from "@/lib/nav";
import { takeActivationTarget } from "@/lib/signup-consent";
import { type Role, useAuth } from "@/providers/auth";

// Landing for a magic-link click or a Google redirect (ADR-092). GoTrue's client picks the
// session out of the URL; we then provision via /auth/sync (consent parked by the sign-up screen
// rides along). No parked consent — link opened on another device — means asking for it here.
export default function AuthCallback() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { refreshRoles, consentRequired } = useAuth();
  const [state, setState] = useState<"working" | "expired" | "consent">(
    "working",
  );
  const started = useRef(false);

  async function land(roles: Role[]) {
    await flushBetaAnswers().catch(() => false);
    const home = homeTarget(roles);
    // New members go into the A1 onboarding; it resumes or shows the plan when already done.
    // A porte B activation gets the short B-4 version (Q1 + Q5, ADR-093).
    const target =
      home === "/app" ? (takeActivationTarget() ?? "/app/onboarding") : home;
    navigate(target, { replace: true });
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const query = new URLSearchParams(window.location.search);
    const errorCode = hash.get("error_code") ?? query.get("error_code");
    if (errorCode) {
      setState("expired");
      return;
    }
    void (async () => {
      const { data } = await authClient.getSession();
      if (!data.session) {
        setState("expired");
        return;
      }
      const roles = await refreshRoles();
      if (roles.every((r) => r === "anonymous")) {
        setState("consent");
        return;
      }
      await land(roles);
    })();
  }, []);

  if (state === "expired") {
    return (
      <AuthLayout title={t("auth.login.title")}>
        <p className="text-sm">{t("auth.email.expired")}</p>
        <Button asChild className="w-full">
          <Link to="/login">{t("auth.email.getNew")}</Link>
        </Button>
      </AuthLayout>
    );
  }
  if (state === "consent" && consentRequired) {
    return (
      <AuthLayout title={t("auth.consent.title")}>
        <ConsentForm
          onDone={() => {
            void refreshRoles().then(land);
          }}
        />
      </AuthLayout>
    );
  }
  if (state === "consent") {
    return (
      <AuthLayout title={t("auth.login.title")}>
        <p className="text-sm text-destructive">{t("auth.login.apiRefused")}</p>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout title={t("auth.login.title")}>
      <p className="text-sm text-muted-foreground">
        {t("auth.callback.signingIn")}
      </p>
    </AuthLayout>
  );
}
