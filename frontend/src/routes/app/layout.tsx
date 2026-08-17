import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Outlet, useSearchParams } from "react-router";
import { toast } from "sonner";

import { DataPrivacySection } from "@/components/account/data-privacy";
import { RoleGate } from "@/components/role-gate";
import { AppShell } from "@/components/shell/app-shell";
import { APP_NAV } from "@/components/shell/nav-config";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useTranslation } from "@/i18n";
import { ApiError } from "@/lib/api";
import { PLANS } from "@/lib/constants";
import { errorMessage } from "@/lib/errors";
import { qk, useEvents, useSubscribe, useUpdateProfile } from "@/lib/queries";

// After returning from Stripe hosted Checkout (real mode), the browser lands on /app?checkout=…
// (the SPA left for Stripe, so the mutation's onSuccess toast never ran). Confirm here, refetch so
// the gate lifts once the webhook has activated the sub, and clear the param so a refresh is quiet.
function useCheckoutReturnToast() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const qc = useQueryClient();
  const checkout = params.get("checkout");
  useEffect(() => {
    if (!checkout) return;
    if (checkout === "success") {
      toast.success(t("checkout.confirmed"));
      void qc.invalidateQueries({ queryKey: qk.events });
      void qc.invalidateQueries({ queryKey: qk.me });
      void qc.invalidateQueries({ queryKey: qk.accountSubscription });
    } else if (checkout === "cancelled") {
      toast(t("checkout.cancelled"));
    }
    const next = new URLSearchParams(params);
    next.delete("checkout");
    setParams(next, { replace: true });
  }, [checkout, params, setParams, qc, t]);
}

// End-user surface shell (ADR-062) + subscription gate (ADR-016). The gate lives here, in the
// layout: until the member is subscribed, /events returns 402 and we render "Abonnement requis"
// in place of the child screens. Account/GDPR actions stay reachable even when gated (ADR-016).
export default function AppLayout() {
  return (
    <RoleGate allow={["user", "admin", "super_admin"]}>
      <AppShellGate />
    </RoleGate>
  );
}

function AppShellGate() {
  useCheckoutReturnToast();
  const events = useEvents();
  const updateProfile = useUpdateProfile();
  const gated =
    events.error instanceof ApiError && events.error.problem.status === 402;

  return (
    <AppShell
      surface="app"
      title="NewHere"
      nav={APP_NAV}
      onLocaleChange={(locale) => updateProfile.mutate({ locale })}
    >
      {gated ? (
        <div className="space-y-6">
          <SubscriptionGate />
          <DataPrivacySection />
        </div>
      ) : (
        <Outlet />
      )}
    </AppShell>
  );
}

function SubscriptionGate() {
  const { t } = useTranslation();
  const subscribe = useSubscribe();
  // A partner's subscription coupon was impossible to enter anywhere (client feedback
  // 2026-08-17); the API has always accepted one (ADR-025).
  const [promoCode, setPromoCode] = useState("");
  return (
    <Card className="space-y-3 bg-gradient-to-br from-brand to-brand-strong p-6 text-center text-brand-foreground shadow">
      <h2 className="font-serif text-3xl leading-none">
        {t("gate.subscription.title")}
      </h2>
      <p className="text-sm text-brand-foreground/90">
        {t("gate.subscription.detail")}
      </p>
      {subscribe.error && (
        <p className="rounded-md bg-black/20 p-2 text-sm">
          {errorMessage(subscribe.error)}
        </p>
      )}
      <div className="mx-auto w-full max-w-xs space-y-1.5 text-left">
        <Label htmlFor="gate-promo" className="text-brand-foreground/90">
          {t("checkout.promoLabel")}
        </Label>
        <Input
          id="gate-promo"
          value={promoCode}
          onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
          placeholder={t("checkout.promoPlaceholder")}
          className="bg-background/90 uppercase text-foreground"
        />
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {PLANS.map((plan) => (
          <Button
            key={plan.value}
            variant="secondary"
            onClick={() =>
              subscribe.mutate({
                plan: plan.value as "monthly" | "semiannual",
                promoCode: promoCode.trim() || null,
              })
            }
            disabled={subscribe.isPending}
          >
            {t(plan.labelKey)}
          </Button>
        ))}
      </div>
    </Card>
  );
}
