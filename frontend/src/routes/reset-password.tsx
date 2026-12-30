import { useState } from "react";
import { Link, useNavigate } from "react-router";

import { AuthLayout } from "@/components/auth/auth-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTranslation } from "@/i18n";
import { homeTarget } from "@/lib/nav";
import { PASSWORD_MIN_LENGTH, missingPasswordRules } from "@/lib/password";
import { useAuth } from "@/providers/auth";

// Landing for the password-reset email link. GoTrue verifies the recovery token and redirects
// here, establishing a temporary session (detected from the URL by the client). The user picks a
// new password; on success we route them into the app by role.
export default function ResetPassword() {
  const { t } = useTranslation();
  const { updatePassword, refreshRoles, loading, roles } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const authed = !loading && !roles.every((r) => r === "anonymous");

  async function onSubmit(form: HTMLFormElement) {
    const password = String(new FormData(form).get("password"));
    const missing = missingPasswordRules(password);
    if (missing.length) {
      setError(
        t("auth.password.missing", {
          list: missing.map((k) => t(k)).join(", "),
        }),
      );
      return;
    }
    setPending(true);
    setError(null);
    const { error } = await updatePassword(password);
    if (error) {
      setPending(false);
      setError(error);
      return;
    }
    const next = await refreshRoles();
    setPending(false);
    navigate(homeTarget(next));
  }

  return (
    <AuthLayout title={t("auth.reset.title")}>
      {loading ? (
        <p className="text-sm text-muted-foreground">
          {t("auth.reset.checkingLink")}
        </p>
      ) : !authed ? (
        <>
          <p className="text-sm text-muted-foreground">
            {t("auth.reset.invalidLink")}
          </p>
          <p className="text-sm">
            <Link
              to="/forgot-password"
              className="text-primary underline-offset-4 hover:underline"
            >
              {t("auth.reset.resend")}
            </Link>
          </p>
        </>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {t("auth.reset.detail")}
          </p>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void onSubmit(e.currentTarget);
            }}
          >
            <Input
              name="password"
              type="password"
              autoComplete="new-password"
              placeholder={t("auth.reset.placeholder")}
              aria-label={t("field.password")}
              minLength={PASSWORD_MIN_LENGTH}
              required
            />
            <p className="text-xs text-muted-foreground">
              {t("auth.password.rule")}
            </p>
            <Button type="submit" disabled={pending} className="w-full">
              {pending ? "…" : t("auth.reset.submit")}
            </Button>
          </form>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </>
      )}
    </AuthLayout>
  );
}
