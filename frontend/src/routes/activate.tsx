import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";

import { AuthLayout } from "@/components/auth/auth-layout";
import {
  ConsentForm,
  EmailCodeSignIn,
  GoogleButton,
} from "@/components/auth/passwordless";
import { useTranslation } from "@/i18n";
import { homeTarget } from "@/lib/nav";
import {
  type SignupConsent,
  rememberActivation,
  takeActivationTarget,
} from "@/lib/signup-consent";
import { type Role, useAuth } from "@/providers/auth";

type Step = NonNullable<SignupConsent["activation_step"]>;
const STEPS: Step[] = ["B-3", "M4", "M5", "B-5", "B-6"];

// B-4 « Activer mon espace » (porte B, ADR-093), from the confirmation screen (B-3) or an email
// (M4/M5…). Email prefilled; magic link + code first, Google below. The 18+ + CGV boxes ticked at
// the purchase count server-side, so there is nothing to tick again — unless the address used
// here has no purchase (then the consent form shows). Then Q1 + Q5 only.
export default function Activate() {
  const { t, locale, setLocale } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { refreshRoles, consentRequired } = useAuth();
  const email = params.get("email") ?? "";
  const raw = params.get("step") as Step | null;
  const step: Step = raw && STEPS.includes(raw) ? raw : "B-3";
  const [needsConsent, setNeedsConsent] = useState(false);

  useEffect(() => {
    const lang = params.get("lang");
    if (lang === "fr" || lang === "en" || lang === "es") setLocale(lang);
  }, [params, setLocale]);

  useEffect(() => {
    rememberActivation(step, locale);
  }, [step, locale]);

  function land(roles: Role[]) {
    const home = homeTarget(roles);
    navigate(
      home === "/app" ? (takeActivationTarget() ?? "/app/onboarding") : home,
      { replace: true },
    );
  }

  if (needsConsent && consentRequired) {
    return (
      <AuthLayout title={t("auth.consent.title")}>
        <ConsentForm onDone={() => void refreshRoles().then(land)} />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={t("porteB.activate.title")}>
      <p className="text-sm text-muted-foreground">
        {t("porteB.activatePage.sub")}
      </p>
      <EmailCodeSignIn
        initialEmail={email}
        onVerified={async () => {
          const roles = await refreshRoles();
          if (roles.every((r) => r === "anonymous")) {
            setNeedsConsent(true);
            return;
          }
          land(roles);
        }}
      />
      <GoogleButton />
    </AuthLayout>
  );
}
