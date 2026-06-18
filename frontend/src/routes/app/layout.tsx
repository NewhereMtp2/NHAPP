import { Outlet } from "react-router";

import { DataPrivacySection } from "@/components/account/data-privacy";
import { RoleGate } from "@/components/role-gate";
import { AppShell } from "@/components/shell/app-shell";
import { APP_NAV } from "@/components/shell/nav-config";
import { Button } from "@/components/ui/button";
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
    <section className="space-y-3 rounded-md border p-4 text-center">
      <h2 className="font-semibold">Abonnement requis</h2>
      <p className="text-sm text-muted-foreground">
        L'app est réservée aux abonnés. Active un abonnement de test pour
        débloquer.
      </p>
      {subscribe.error && (
        <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {errorMessage(subscribe.error)}
        </p>
      )}
      <div className="flex flex-wrap justify-center gap-2">
        <Button
          onClick={() => subscribe.mutate("monthly")}
          disabled={subscribe.isPending}
        >
          Mensuel (test)
        </Button>
        <Button
          variant="outline"
          onClick={() => subscribe.mutate("semiannual")}
          disabled={subscribe.isPending}
        >
          6 mois (test)
        </Button>
      </div>
    </section>
  );
}
