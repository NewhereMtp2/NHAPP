import { Loader2 } from "lucide-react";
import { useEffect } from "react";
import { useOutletContext, useSearchParams } from "react-router";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { type TranslationKey, useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import {
  usePartnerPayments,
  useRefreshPartnerPayments,
  useStartStripeOnboarding,
} from "@/lib/queries";
import type { PartnerOutletContext } from "@/routes/partner/layout";

// Stripe Connect onboarding (ADR-105): status + a button that opens Stripe's hosted form.
// Stripe sends the partner back here with ?stripe=return (re-read the status) or
// ?stripe=refresh (the link expired: open a fresh one).

const EMOJI: Record<string, string> = {
  none: "💳",
  pending: "⏳",
  active: "✅",
  restricted: "⚠️",
};

export default function PartnerPaymentsRoute() {
  const { t } = useTranslation();
  const { partner } = useOutletContext<PartnerOutletContext>();
  const [params, setParams] = useSearchParams();
  const status = usePartnerPayments(partner.id);
  const start = useStartStripeOnboarding(partner.id);
  const refresh = useRefreshPartnerPayments(partner.id);

  const open = () =>
    start.mutate(undefined, {
      onSuccess: ({ url }) => window.location.assign(url),
      onError: (err) => toast.error(errorMessage(err)),
    });

  const back = params.get("stripe");
  // Run once on return from Stripe.
  useEffect(() => {
    if (!back) return;
    setParams({}, { replace: true });
    if (back === "refresh") open();
    else refresh.mutate();
  }, [back]);

  if (!status.data) return <Loader2 className="mx-auto size-6 animate-spin" />;
  const s = status.data;
  const busy = start.isPending || refresh.isPending;

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="font-serif text-3xl">{t("payments.title")}</h1>
        <p className="text-muted-foreground">{t("payments.subtitle")}</p>
      </header>

      <Card className="space-y-4 p-5 shadow-sm sm:p-7">
        <div className="flex items-start gap-3">
          <span className="text-3xl" aria-hidden>
            {EMOJI[s.status] ?? "💳"}
          </span>
          <div className="space-y-1">
            <h2 className="font-semibold">
              {t(`payments.status.${s.status}` as TranslationKey)}
            </h2>
            <p className="text-sm text-muted-foreground">
              {t(`payments.hint.${s.status}` as TranslationKey)}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {s.status !== "active" && (
            <Button onClick={open} disabled={busy}>
              {busy && <Loader2 className="size-4 animate-spin" />}
              {t(
                s.status === "none"
                  ? "payments.connect"
                  : "payments.continue",
              )}
            </Button>
          )}
          {s.status !== "none" && (
            <Button
              variant="outline"
              onClick={() => refresh.mutate()}
              disabled={busy}
            >
              {t("payments.refresh")}
            </Button>
          )}
        </div>
      </Card>

      <Card className="space-y-2 p-5 text-sm shadow-sm">
        <h2 className="font-semibold">{t("payments.terms")}</h2>
        <p>
          {t(
            s.fees_payer === "newhere"
              ? "payments.terms.newhere"
              : "payments.terms.partner",
            { rate: s.commission_rate_pct },
          )}
        </p>
        <p className="text-muted-foreground">{t("payments.terms.payout")}</p>
      </Card>
    </div>
  );
}
