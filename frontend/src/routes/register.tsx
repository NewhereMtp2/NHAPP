import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";

import { AuthLayout } from "@/components/auth/auth-layout";
import {
  ConsentFields,
  EmailCodeSignIn,
  GOOGLE_ENABLED,
  GoogleButton,
} from "@/components/auth/passwordless";
import {
  type BetaAnswers,
  BetaQuestionnaire,
} from "@/components/beta/beta-questionnaire";
import {
  flushBetaAnswers,
  parkBetaAnswers,
} from "@/components/beta/pending-signup";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LOCALES, type Locale, useTranslation } from "@/i18n";
import { track } from "@/lib/analytics";
import { LANGUAGES } from "@/lib/constants";
import { homeTarget } from "@/lib/nav";
import { rememberConsent } from "@/lib/signup-consent";
import { useAuth } from "@/providers/auth";

type Step = "survey" | "language" | "account";
const STEPS: Step[] = ["survey", "language", "account"];

// Beta sign-up (ADR-090): questionnaire → language → account (passwordless + 18+, ADR-092). The questionnaire comes first on
// purpose (beta evaluation), and is kept in memory until the account exists, then stored with
// PUT /account/beta-survey. The language chosen here is written to the account (users.locale),
// and from then on only changes from the profile.
// Auth itself is self-hosted GoTrue (ADR-039); /auth/sync provisions the local account.
export default function Register() {
  const { t, locale, setLocale } = useTranslation();
  const { refreshRoles } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>("survey");
  const [answers, setAnswers] = useState<BetaAnswers | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [consent, setConsent] = useState({ adult: false, terms: false });
  const [displayName, setDisplayName] = useState("");
  const index = STEPS.indexOf(step);

  // A1-0 landing (analytics spec, ADR-094): language + where the visitor came from.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    track("landing_viewed", {
      locale,
      source: q.get("utm_source") ?? q.get("ref") ?? "direct",
    });
    // Once per visit of the screen, not on every language switch.
  }, []);

  // Runs once GoTrue has a session (code typed on this screen). A magic-link click or a Google
  // redirect lands on /auth/callback instead, which does the same (ADR-092).
  async function finish() {
    const roles = await refreshRoles();
    if (roles.every((r) => r === "anonymous")) {
      setError(t("auth.register.apiRefused"));
      return;
    }
    try {
      await flushBetaAnswers();
      track("beta_signup_completed", { locale });
    } catch {
      // The account exists either way; don't trap the tester on this screen.
      toast.error(t("beta.signup.surveyFailed"));
    }
    // A new member goes straight into the A1 onboarding (ADR-091).
    const home = homeTarget(roles);
    navigate(home === "/app" ? "/app/onboarding" : home);
  }

  function updateConsent(next: { adult: boolean; terms: boolean }) {
    setConsent(next);
    if (next.adult && next.terms) {
      rememberConsent({ adult_confirmed: true, terms_accepted: true, locale });
      if (answers) parkBetaAnswers(answers, locale);
    }
  }
  const consented = consent.adult && consent.terms;

  const title =
    step === "survey"
      ? t("beta.signup.surveyTitle")
      : step === "language"
        ? t("beta.signup.languageTitle")
        : t("beta.signup.accountTitle");

  return (
    <AuthLayout title={title} wide={step === "survey"}>
      <p className="text-xs font-bold uppercase tracking-wide text-brand-ink">
        {t("beta.signup.step", { current: index + 1, total: STEPS.length })}
      </p>

      {step === "survey" && (
        <>
          <p className="text-sm text-muted-foreground">
            {t("beta.signup.surveyIntro")}
          </p>
          <BetaQuestionnaire
            defaultValues={answers ?? undefined}
            onSubmit={(a) => {
              setAnswers(a);
              track("beta_survey_filled");
              setStep("language");
              window.scrollTo({ top: 0 });
            }}
          />
        </>
      )}

      {step === "language" && (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {t("beta.signup.languageIntro")}
          </p>
          <div
            role="radiogroup"
            aria-label={t("language.label")}
            className="grid gap-2"
          >
            {LOCALES.map((l) => {
              const label = LANGUAGES.find((x) => x.value === l)?.labelKey;
              return (
                <button
                  key={l}
                  type="button"
                  role="radio"
                  aria-checked={l === locale}
                  onClick={() => setLocale(l as Locale)}
                  className={
                    "rounded-xl border px-4 py-3 text-left font-semibold transition-colors " +
                    (l === locale
                      ? "border-primary bg-accent text-accent-foreground"
                      : "bg-card hover:bg-secondary")
                  }
                >
                  {label ? t(label) : l.toUpperCase()}
                </button>
              );
            })}
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              className="rounded-full"
              onClick={() => setStep("survey")}
            >
              {t("beta.signup.back")}
            </Button>
            <Button
              className="flex-1 rounded-full"
              onClick={() => setStep("account")}
            >
              {t("beta.signup.next")}
            </Button>
          </div>
        </div>
      )}

      {step === "account" && (
        <div className="space-y-4">
          <Input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            autoComplete="given-name"
            placeholder={t("beta.signup.name")}
            aria-label={t("beta.signup.name")}
          />
          <ConsentFields
            adult={consent.adult}
            terms={consent.terms}
            onChange={updateConsent}
          />
          <GoogleButton disabled={!consented} />
          {GOOGLE_ENABLED && (
            <p className="text-center text-xs text-muted-foreground">
              {t("auth.or")}
            </p>
          )}
          <EmailCodeSignIn
            disabled={!consented}
            displayName={displayName.trim() || undefined}
            onVerified={finish}
          />
          <Button
            type="button"
            variant="outline"
            className="rounded-full"
            onClick={() => setStep("language")}
          >
            {t("beta.signup.back")}
          </Button>
        </div>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}
      <p className="text-sm text-muted-foreground">
        {t("auth.register.haveAccount")}{" "}
        <Link
          to="/login"
          className="text-primary underline-offset-4 hover:underline"
        >
          {t("auth.register.signIn")}
        </Link>
      </p>
    </AuthLayout>
  );
}
