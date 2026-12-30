import { Mail } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";

import {
  ConsentFields,
  ConsentForm,
  EmailCodeStep,
  GoogleButton,
} from "@/components/auth/passwordless";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useTranslation } from "@/i18n";
import { track } from "@/lib/analytics";
import { homeTarget } from "@/lib/nav";
import { missingPasswordRules } from "@/lib/password";
import { rememberConsent } from "@/lib/signup-consent";
import { cn } from "@/lib/utils";
import { useAuth } from "@/providers/auth";

type Mode = "signup" | "signin";

/**
 * Sign-up / sign-in card of the home page (ADR-112). Email + password first; Google and the
 * email link below.
 *
 * Signing up with a password still proves the address first: we send the code (ADR-092), and only
 * save the password once it is verified. GoTrue runs with autoconfirm, so a plain `signUp` would
 * open an account — and collect its guest purchases — on someone else's address.
 *
 * `onHold` asks the page not to redirect on its own while this card finishes the sign-up.
 */
export function AuthCard({ onHold }: { onHold: (hold: boolean) => void }) {
  const { t, locale } = useTranslation();
  const {
    roles,
    signIn,
    refreshRoles,
    requestEmailCode,
    updatePassword,
    consentRequired,
  } = useAuth();
  const navigate = useNavigate();
  const form = useRef<HTMLFormElement>(null);
  const finishing = useRef(false);
  const [mode, setMode] = useState<Mode>("signup");
  const [consent, setConsent] = useState({ adult: false, terms: false });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // The email was sent. The password stays in memory only, never in storage.
  const [sent, setSent] = useState<{ email: string; password?: string } | null>(
    null,
  );
  const signup = mode === "signup";
  const authed = !roles.every((r) => r === "anonymous");

  function switchTo(next: Mode) {
    setMode(next);
    setError(null);
  }

  /** Sign-up only: both boxes ticked, and parked for the first /auth/sync (ADR-092). */
  function consentGiven(): boolean {
    if (!signup) return true;
    if (!(consent.adult && consent.terms)) {
      setError(t("home.auth.needConsent"));
      return false;
    }
    rememberConsent({ adult_confirmed: true, terms_accepted: true, locale });
    return true;
  }

  async function sendCode(email: string, password?: string) {
    setPending(true);
    setError(null);
    if (signup) {
      track("signup_started", { method: password ? "password" : "email" });
    }
    const { error } = await requestEmailCode(email, { locale });
    setPending(false);
    if (error) {
      setError(t("home.auth.sendFailed"));
      return;
    }
    onHold(true);
    setSent({ email, password });
  }

  async function onSubmit(el: HTMLFormElement) {
    const data = new FormData(el);
    const email = String(data.get("email")).trim();
    const password = String(data.get("password"));
    if (signup) {
      const missing = missingPasswordRules(password);
      if (missing.length) {
        setError(
          t("auth.password.missing", {
            list: missing.map((k) => t(k)).join(", "),
          }),
        );
        return;
      }
      if (consentGiven()) await sendCode(email, password);
      return;
    }
    setPending(true);
    setError(null);
    const { error } = await signIn(email, password);
    if (error) {
      setPending(false);
      setError(
        /invalid login/i.test(error) ? t("home.auth.badCredentials") : error,
      );
      return;
    }
    const next = await refreshRoles();
    setPending(false);
    // Signed in → the page redirects by role. An identity with no account yet gets the consent
    // form below (`consentRequired`).
    if (next.every((r) => r === "anonymous")) {
      setError(t("auth.login.apiRefused"));
    }
  }

  function onEmailLink() {
    const input = form.current?.elements.namedItem("email");
    if (!(input instanceof HTMLInputElement)) return;
    const email = input.value.trim();
    if (!email || !input.checkValidity()) {
      setError(t("home.auth.needEmail"));
      input.focus();
      return;
    }
    if (consentGiven()) void sendCode(email);
  }

  /** GoTrue has a session: create/refresh the account, save the password, leave. */
  async function finish() {
    if (finishing.current) return;
    finishing.current = true;
    const next = await refreshRoles();
    if (next.every((r) => r === "anonymous")) {
      finishing.current = false;
      setError(t("auth.login.apiRefused"));
      return;
    }
    if (sent?.password) {
      const { error } = await updatePassword(sent.password);
      if (error) toast.error(t("home.auth.passwordNotSaved"));
    }
    const home = homeTarget(next);
    // The onboarding resumes, or shows the plan when it is already done (ADR-091).
    navigate(home === "/app" && signup ? "/app/onboarding" : home);
  }

  // The link was clicked in another tab: the session reaches this one, which holds the password.
  useEffect(() => {
    if (sent && authed) void finish();
  }, [sent, authed]);

  useEffect(() => {
    if (consentRequired) onHold(true);
  }, [consentRequired]);

  const card =
    "relative flex flex-col gap-4 rounded-2xl bg-card p-5 shadow-xl sm:p-8";

  if (consentRequired) {
    return (
      <section aria-label={t("home.auth.label")} className={card}>
        <ConsentForm onDone={() => void finish()} />
      </section>
    );
  }

  if (sent) {
    return (
      <section aria-label={t("home.auth.label")} className={card}>
        <EmailCodeStep
          email={sent.email}
          note={sent.password ? t("home.auth.codeForPassword") : undefined}
          onVerified={finish}
          onChangeEmail={() => {
            setSent(null);
            onHold(false);
          }}
        />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </section>
    );
  }

  return (
    <section aria-label={t("home.auth.label")} className={card}>
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-accent p-1">
        {(["signup", "signin"] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => switchTo(m)}
            className={cn(
              "h-11 rounded-lg text-sm font-bold text-accent-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              mode === m && "bg-card shadow-sm",
            )}
          >
            {t(m === "signup" ? "home.auth.signup" : "home.auth.signin")}
          </button>
        ))}
      </div>
      <h2 className="text-xl font-bold leading-tight">
        {t(signup ? "home.auth.signupTitle" : "home.auth.signinTitle")}
      </h2>

      <form
        ref={form}
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void onSubmit(e.currentTarget);
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="home-email" className="block">
            {t("field.email")}
          </Label>
          <Input
            id="home-email"
            name="email"
            type="email"
            autoComplete={signup ? "email" : "username"}
            required
            className="h-11"
          />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <Label htmlFor="home-password">{t("field.password")}</Label>
            {!signup && (
              <Link
                to="/forgot-password"
                className="text-sm text-primary underline-offset-4 hover:underline"
              >
                {t("auth.login.forgot")}
              </Link>
            )}
          </div>
          <div className="relative">
            <Input
              id="home-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete={signup ? "new-password" : "current-password"}
              aria-describedby={signup ? "home-password-rule" : undefined}
              required
              className="h-11 pr-24"
            />
            <button
              type="button"
              aria-controls="home-password"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute inset-y-0 right-0 rounded-md px-3 text-sm font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t(showPassword ? "auth.password.hide" : "auth.password.show")}
            </button>
          </div>
          {signup && (
            <p
              id="home-password-rule"
              className="text-xs text-muted-foreground"
            >
              {t("auth.password.rule")}
            </p>
          )}
        </div>
        {signup && (
          <ConsentFields
            adult={consent.adult}
            terms={consent.terms}
            onChange={setConsent}
          />
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button
          type="submit"
          disabled={pending}
          className="h-12 rounded-full text-base font-bold"
        >
          {pending
            ? "…"
            : t(signup ? "auth.register.submit" : "auth.login.submit")}
        </Button>
      </form>

      <div className="flex items-center gap-3 text-sm text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        {t("auth.or")}
        <span className="h-px flex-1 bg-border" />
      </div>
      <div className="flex flex-col gap-2.5">
        <GoogleButton
          guard={consentGiven}
          className="h-11 rounded-full font-semibold"
        />
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={onEmailLink}
          className="h-11 rounded-full font-semibold"
        >
          <Mail aria-hidden className="h-[18px] w-[18px] text-primary" />
          {t("home.auth.link")}
        </Button>
      </div>
    </section>
  );
}
