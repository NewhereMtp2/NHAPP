import { Check } from "lucide-react";

import { Card } from "@/components/ui/card";
import { useTranslation } from "@/i18n";
import { BETA_PLANS } from "@/lib/constants";
import { useIsPremium } from "@/lib/queries";

/**
 * The three Beta plans (ADR-090): Gratuite (live — every tester is on it), Premium and Coaching
 * (announced, "bientôt disponible"). Nothing to buy here yet; the card exists to make what
 * Premium would add visible next to what the tester already has.
 */
export function PlansCard() {
  const { t } = useTranslation();
  const isPremium = useIsPremium();
  const current = isPremium ? "premium" : "free";

  return (
    <Card className="space-y-4 p-4 shadow-sm">
      <h2 className="font-serif text-2xl">{t("beta.plans.title")}</h2>
      <div className="grid gap-3 md:grid-cols-3">
        {BETA_PLANS.map((plan) => {
          const isCurrent = plan.value === current;
          return (
            <div
              key={plan.value}
              className={
                "flex flex-col gap-3 rounded-xl border p-4 " +
                (isCurrent ? "border-primary bg-accent/60" : "bg-card")
              }
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-lg font-extrabold">{t(plan.labelKey)}</h3>
                {isCurrent ? (
                  <span className="rounded-full bg-primary px-2.5 py-0.5 text-[11px] font-bold text-primary-foreground">
                    {t("beta.plans.current")}
                  </span>
                ) : !plan.available ? (
                  <span className="rounded-full bg-premium px-2.5 py-0.5 text-[11px] font-bold text-premium-foreground">
                    {t("beta.plans.soon")}
                  </span>
                ) : null}
              </div>
              <ul className="space-y-1.5 text-sm">
                {plan.features.map((k) => (
                  <li key={k} className="flex gap-2">
                    <Check
                      className="mt-0.5 size-4 shrink-0 text-brand-ink"
                      aria-hidden
                    />
                    {t(k)}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
