import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";

import { AuthLayout } from "@/components/auth/auth-layout";
import {
  ConsentForm,
  EmailCodeSignIn,
  GOOGLE_ENABLED,
  GoogleButton,
} from "@/components/auth/passwordless";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { useTranslation } from "@/i18n";
import { postLoginTarget } from "@/lib/nav";
import { useAuth } from "@/providers/auth";

// Sign in (ADR-092): magic link + 6-digit code first, Google when configured; email + password
// stays available for accounts created before ADR-092, with a nudge towards the link.
export default function Login() {
  const { t } = useTranslation();
  const { signIn, refreshRoles, consentRequired } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get("next");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function land() {
    const roles = await refreshRoles();
    if (roles.every((r) => r === "anonymous")) {
      // A new address with no account yet re-renders into the consent form below
      // (`consentRequired`, ADR-092); otherwise the API really refused.
      // Deliberately not "is the backend running on :8000?" — that message shipped to production
      // and told a beta tester about our dev setup (client audit 2026-08-17).
      setError(t("auth.login.apiRefused"));
      return;
    }
    // `next` only wins when it is a real destination — a bare surface root is just where
    // RoleGate happened to bounce the visitor, and honouring it sent an admin to /app.
    navigate(postLoginTarget(next, roles));
  }

  async function onPasswordSubmit(form: HTMLFormElement) {
    setPending(true);
    setError(null);
    const data = new FormData(form);
    const { error } = await signIn(
      String(data.get("email")),
      String(data.get("password")),
    );
    if (error) {
      setPending(false);
      setError(error);
      return;
    }
    await land();
    setPending(false);
  }

  if (consentRequired) {
    return (
      <AuthLayout title={t("auth.consent.title")}>
        <ConsentForm onDone={() => void land()} />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={t("auth.login.title")}>
      <GoogleButton />
      {GOOGLE_ENABLED && (
        <p className="text-center text-xs text-muted-foreground">
          {t("auth.or")}
        </p>
      )}
      <EmailCodeSignIn onVerified={land} />

      <Collapsible>
        <CollapsibleTrigger className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          {t("auth.login.withPassword")}
        </CollapsibleTrigger>
        <CollapsibleContent className="space-y-3 pt-3">
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void onPasswordSubmit(e.currentTarget);
            }}
          >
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
              autoComplete="current-password"
              placeholder={t("field.password")}
              aria-label={t("field.password")}
              required
            />
            <Button type="submit" disabled={pending} className="w-full">
              {pending ? "…" : t("auth.login.submit")}
            </Button>
          </form>
          <p className="text-xs text-muted-foreground">
            {t("auth.login.passwordHint")}
          </p>
          <p className="text-sm">
            <Link
              to="/forgot-password"
              className="text-muted-foreground underline-offset-4 hover:underline"
            >
              {t("auth.login.forgot")}
            </Link>
          </p>
        </CollapsibleContent>
      </Collapsible>

      {error && <p className="text-sm text-destructive">{error}</p>}
      <p className="text-sm text-muted-foreground">
        {t("auth.login.noAccount")}{" "}
        <Link
          to="/register"
          className="text-primary underline-offset-4 hover:underline"
        >
          {t("auth.login.createAccount")}
        </Link>
      </p>
    </AuthLayout>
  );
}
