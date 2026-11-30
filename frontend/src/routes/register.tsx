import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";

import { AuthLayout } from "@/components/auth/auth-layout";
import {
  type BetaAnswers,
  BetaQuestionnaire,
  PASSION_SLUGS,
} from "@/components/beta/beta-questionnaire";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LOCALES, type Locale, useTranslation } from "@/i18n";
import { track } from "@/lib/analytics";
import { apiFetch } from "@/lib/api";
import { LANGUAGES } from "@/lib/constants";
import { homeTarget } from "@/lib/nav";
import { useAuth } from "@/providers/auth";

type Step = "survey" | "language" | "account";
const STEPS: Step[] = ["survey", "language", "account"];

// Beta sign-up (ADR-090): questionnaire → language → account. The questionnaire comes first on
// purpose (beta evaluation), and is kept in memory until the account exists, then stored with
// PUT /account/beta-survey. The language chosen here is written to the account (users.locale),
// and from then on only changes from the profile.
// Auth itself is self-hosted GoTrue (ADR-039); /auth/sync provisions the local account.
export default function Register() {
  const { t, locale, setLocale } = useTranslation();
  const { signUp, refreshRoles } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>("survey");
  const [answers, setAnswers] = useState<BetaAnswers | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const index = STEPS.indexOf(step);

  async function persistBetaData(displayName: string, a: BetaAnswers) {
    const known = new Set<string>(PASSION_SLUGS);
    const extra = a.passions_other
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    await apiFetch("/profile", {
      method: "PATCH",
      body: JSON.stringify({
        locale,
        ...(displayName ? { display_name: displayName } : {}),
        preferred_category_slugs: a.passions.filter((p) => known.has(p)),
        ...(extra.length ? { interests: extra } : {}),
      }),
    });
    await apiFetch("/account/beta-survey", {
      method: "PUT",
      body: JSON.stringify({ answers: { ...a, locale } }),
    });
  }

  async function onSubmit(form: HTMLFormElement) {
    if (!answers) return setStep("survey");
    setPending(true);
    setError(null);
    const data = new FormData(form);
    const { error } = await signUp(
      String(data.get("email")),
      String(data.get("password")),
    );
    if (error) {
      setPending(false);
      setError(error);
      return;
    }
    const roles = await refreshRoles();
    if (roles.every((r) => r === "anonymous")) {
      setPending(false);
      setError(t("auth.register.apiRefused"));
      return;
    }
    try {
      await persistBetaData(
        String(data.get("display_name") ?? "").trim(),
        answers,
      );
      track("beta_signup_completed", { locale });
    } catch {
      // The account exists either way; don't trap the tester on this screen.
      toast.error(t("beta.signup.surveyFailed"));
    }
    setPending(false);
    // A new member goes straight into the A1 onboarding (ADR-091).
    const home = homeTarget(roles);
    navigate(home === "/app" ? "/app/onboarding" : home);
  }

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
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void onSubmit(e.currentTarget);
          }}
        >
          <Input
            name="display_name"
            autoComplete="given-name"
            placeholder={t("beta.signup.name")}
            aria-label={t("beta.signup.name")}
          />
          <Input
            name="email"
            type="email"
            autoComplete="username"
            placeholder={t("field.email")}
            aria-label={t("field.email")}
            required
          />
          <Input
            name="password"
            type="password"
            autoComplete="new-password"
            placeholder={t("auth.register.passwordPlaceholder")}
            aria-label={t("field.password")}
            minLength={6}
            required
          />
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              className="rounded-full"
              onClick={() => setStep("language")}
            >
              {t("beta.signup.back")}
            </Button>
            <Button
              type="submit"
              disabled={pending}
              className="flex-1 rounded-full"
            >
              {pending ? "…" : t("auth.register.submit")}
            </Button>
          </div>
        </form>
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
