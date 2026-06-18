import { Outlet } from "react-router";

import { DataPrivacySection } from "@/components/account/data-privacy";
import { RoleGate } from "@/components/role-gate";
import { AppShell } from "@/components/shell/app-shell";
import { APP_NAV } from "@/components/shell/nav-config";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ApiError } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { useEvents, useSubscribe, useUpdateProfile } from "@/lib/queries";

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
  const subscribe = useSubscribe();
  return (
    <Card className="space-y-3 bg-gradient-to-br from-brand to-brand-strong p-6 text-center text-brand-foreground shadow">
      <h2 className="font-serif text-3xl leading-none">Abonnement requis</h2>
      <p className="text-sm text-brand-foreground/90">
        L'app est réservée aux abonnés. Active un abonnement de test pour
        débloquer.
      </p>
      {subscribe.error && (
        <p className="rounded-md bg-black/20 p-2 text-sm">
          {errorMessage(subscribe.error)}
        </p>
      )}
      <div className="flex flex-wrap justify-center gap-2">
        <Button
          variant="secondary"
          onClick={() => subscribe.mutate("monthly")}
          disabled={subscribe.isPending}
        >
          Mensuel (test)
        </Button>
        <Button
          variant="secondary"
          onClick={() => subscribe.mutate("semiannual")}
          disabled={subscribe.isPending}
        >
          6 mois (test)
        </Button>
      </div>
    </Card>
  );
}
