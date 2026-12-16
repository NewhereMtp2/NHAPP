import { Loader2 } from "lucide-react";
import { useEffect } from "react";
import { Link, useOutletContext, useSearchParams } from "react-router";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { type TranslationKey, useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import {
  usePartnerInvoices,
  usePartnerPayments,
  usePartnerPayouts,
  useRefreshPartnerPayments,
  useStartStripeOnboarding,
} from "@/lib/queries";
import { useFormat } from "@/lib/use-format";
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
  const payouts = usePartnerPayouts(partner.id);
  const invoices = usePartnerInvoices(partner.id);
  const f = useFormat();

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
                s.status === "none" ? "payments.connect" : "payments.continue",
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
        <p className="text-muted-foreground">
          {t("payments.terms.payout", { days: s.payout_delay_days })}
        </p>
      </Card>

      {s.status !== "none" && s.billing_missing.length > 0 && (
        <Card className="space-y-3 border-premium/60 p-5 text-sm shadow-sm">
          <p>{t("payments.billingMissing")}</p>
          <Button asChild size="sm" variant="outline">
            <Link to="/partner/profile">
              {t("payments.billingMissing.cta")}
            </Link>
          </Button>
        </Card>
      )}

      {s.status !== "none" && (
        <Card className="space-y-3 p-5 text-sm shadow-sm">
          <h2 className="font-semibold">{t("payments.invoices")}</h2>
          {invoices.data?.length ? (
            <ul className="divide-y">
              {invoices.data.map((inv) => (
                <li
                  key={inv.id}
                  className="flex flex-wrap items-baseline justify-between gap-2 py-2"
                >
                  <span>
                    <span className="font-medium">
                      {t(`payments.invoice.kind.${inv.kind}` as TranslationKey)}{" "}
                      {inv.number}
                    </span>
                    <span className="ml-2 text-muted-foreground">
                      {inv.period} · {f.price(inv.total_cents, inv.currency)}
                    </span>
                  </span>
                  {inv.pdf_url && (
                    <a
                      href={inv.pdf_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline-offset-4 hover:underline"
                    >
                      {t("payments.invoice.pdf")}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">
              {t("payments.invoices.empty")}
            </p>
          )}
        </Card>
      )}

      {s.status !== "none" && (
        <Card className="space-y-3 p-5 text-sm shadow-sm">
          <h2 className="font-semibold">{t("payments.payouts")}</h2>
          {payouts.data?.length ? (
            <ul className="divide-y">
              {payouts.data.map((p) => (
                <li
                  key={p.id}
                  className="flex flex-wrap items-baseline justify-between gap-2 py-2"
                >
                  <span>
                    <span className="font-medium">
                      {f.price(p.amount_cents, p.currency)}
                    </span>
                    <span className="ml-2 text-muted-foreground">
                      {f.date(p.created_at)} ·{" "}
                      {t("payments.payouts.tickets", { count: p.order_count })}
                    </span>
                  </span>
                  <span
                    className={
                      p.status === "failed" || p.status === "canceled"
                        ? "text-destructive"
                        : "text-muted-foreground"
                    }
                  >
                    {t(`payments.payout.status.${p.status}` as TranslationKey)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">
              {t("payments.payouts.empty")}
            </p>
          )}
        </Card>
      )}
    </div>
  );
}
