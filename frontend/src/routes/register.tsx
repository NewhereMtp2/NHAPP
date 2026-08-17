import { useState } from "react";
import { Link, useNavigate } from "react-router";

import { AuthLayout } from "@/components/auth/auth-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTranslation } from "@/i18n";
import { homeTarget } from "@/lib/nav";
import { useAuth } from "@/providers/auth";

// Sign up against self-hosted GoTrue (ADR-039). In dev GoTrue auto-confirms, so the user is
// logged in immediately; /auth/sync then provisions the local account.
export default function Register() {
  const { t } = useTranslation();
  const { signUp, refreshRoles } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(form: HTMLFormElement) {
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
    setPending(false);
    if (roles.every((r) => r === "anonymous")) {
      setError(t("auth.register.apiRefused"));
      return;
    }
    navigate(homeTarget(roles));
  }

  return (
    <AuthLayout title={t("auth.register.title")}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void onSubmit(e.currentTarget);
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
          autoComplete="new-password"
          placeholder={t("auth.register.passwordPlaceholder")}
          aria-label={t("field.password")}
          minLength={6}
          required
        />
        <Button type="submit" disabled={pending} className="w-full">
          {pending ? "…" : t("auth.register.submit")}
        </Button>
      </form>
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
