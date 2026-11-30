import { useState } from "react";
import { Link } from "react-router";

import { AuthLayout } from "@/components/auth/auth-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTranslation } from "@/i18n";
import { useAuth } from "@/providers/auth";

// Request a password-reset email (GoTrue, ADR-039). The email links back to /reset-password.
export default function ForgotPassword() {
  const { t } = useTranslation();
  const { requestPasswordReset } = useAuth();
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(form: HTMLFormElement) {
    setPending(true);
    setError(null);
    const email = String(new FormData(form).get("email"));
    const { error } = await requestPasswordReset(email);
    setPending(false);
    if (error) {
      setError(error);
      return;
    }
    setSent(true);
  }

  return (
    <AuthLayout title={t("auth.forgot.title")}>
      {sent ? (
        <p className="text-sm text-muted-foreground">{t("auth.forgot.sent")}</p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {t("auth.forgot.detail")}
          </p>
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
            <Button type="submit" disabled={pending} className="w-full">
              {pending ? "…" : t("auth.forgot.submit")}
            </Button>
          </form>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </>
      )}
      <p className="text-sm text-muted-foreground">
        <Link
          to="/login"
          className="text-primary underline-offset-4 hover:underline"
        >
          {t("auth.forgot.backToLogin")}
        </Link>
      </p>
    </AuthLayout>
  );
}
