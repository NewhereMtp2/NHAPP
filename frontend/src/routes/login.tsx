import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";

import { AuthLayout } from "@/components/auth/auth-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTranslation } from "@/i18n";
import { postLoginTarget } from "@/lib/nav";
import { useAuth } from "@/providers/auth";

// Email/password login against self-hosted GoTrue (ADR-039).
export default function Login() {
  const { t } = useTranslation();
  const { signIn, refreshRoles } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get("next");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(form: HTMLFormElement) {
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
    // Provision + read authoritative roles, then route by audience.
    const roles = await refreshRoles();
    setPending(false);
    if (roles.every((r) => r === "anonymous")) {
      // Deliberately not "is the backend running on :8000?" — that message shipped to production
      // and told a beta tester about our dev setup (client audit 2026-08-17).
      setError(t("auth.login.apiRefused"));
      return;
    }
    // `next` only wins when it is a real destination — a bare surface root is just where
    // RoleGate happened to bounce the visitor, and honouring it sent an admin to /app.
    navigate(postLoginTarget(next, roles));
  }

  return (
    <AuthLayout title={t("auth.login.title")}>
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
          autoComplete="current-password"
          placeholder={t("field.password")}
          aria-label={t("field.password")}
          required
        />
        <Button type="submit" disabled={pending} className="w-full">
          {pending ? "…" : t("auth.login.submit")}
        </Button>
      </form>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <p className="text-sm">
        <Link
          to="/forgot-password"
          className="text-muted-foreground underline-offset-4 hover:underline"
        >
          {t("auth.login.forgot")}
        </Link>
      </p>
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
