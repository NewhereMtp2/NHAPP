import { useState } from "react";
import { Link } from "react-router";

import { Button } from "@/components/ui/button";
import { useTranslation } from "@/i18n";

// B-3 « Activez votre espace en 1 clic » (porte B, ADR-093). Leads to /activate with the email
// prefilled; « Plus tard » is always there — the ticket stays valid without an account.
export function ActivationBlock({ email }: { email: string }) {
  const { t, locale } = useTranslation();
  const [later, setLater] = useState(false);
  if (later) {
    return (
      <p className="text-xs text-muted-foreground">
        {t("porteB.activate.laterDone")}
      </p>
    );
  }
  const qs = new URLSearchParams({ email, lang: locale, step: "B-3" });
  return (
    <div className="space-y-3 rounded-lg border bg-muted/40 p-4">
      <p className="font-semibold">{t("porteB.activate.title")}</p>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        <li>{t("porteB.activate.benefit1")}</li>
        <li>{t("porteB.activate.benefit2")}</li>
        <li>{t("porteB.activate.benefit3")}</li>
      </ul>
      <Button asChild className="w-full">
        <Link to={`/activate?${qs.toString()}`} target="_top">
          {t("porteB.activate.cta")}
        </Link>
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="w-full"
        onClick={() => setLater(true)}
      >
        {t("porteB.activate.later")}
      </Button>
    </div>
  );
}
