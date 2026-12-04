import { useEffect } from "react";
import { useSearchParams } from "react-router";

import { AuthLayout } from "@/components/auth/auth-layout";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import { useJourneyUnsubscribe } from "@/lib/queries";

// One-click opt-out of M6 « Activer le matching » (ADR-096). No account needed: the link is
// signed. A button, not an automatic call, so email link scanners never unsubscribe anyone.
export default function Unsubscribe() {
  const { t, setLocale } = useTranslation();
  const [params] = useSearchParams();
  const email = params.get("email") ?? "";
  const token = params.get("t") ?? "";
  const unsubscribe = useJourneyUnsubscribe();

  useEffect(() => {
    const lang = params.get("lang");
    if (lang === "fr" || lang === "en" || lang === "es") setLocale(lang);
  }, [params, setLocale]);

  return (
    <AuthLayout title={t("unsubscribe.title")}>
      {unsubscribe.isSuccess ? (
        <p className="text-sm">{t("unsubscribe.done")}</p>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {t("unsubscribe.lead", { email })}
          </p>
          <Button
            className="w-full"
            disabled={unsubscribe.isPending || !email || !token}
            onClick={() => unsubscribe.mutate({ email, t: token })}
          >
            {t("unsubscribe.confirm")}
          </Button>
          {unsubscribe.error && (
            <p className="text-sm text-destructive">
              {errorMessage(unsubscribe.error)}
            </p>
          )}
        </div>
      )}
    </AuthLayout>
  );
}
