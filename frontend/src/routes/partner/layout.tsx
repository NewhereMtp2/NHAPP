import { Outlet } from "react-router";

import { RoleGate } from "@/components/role-gate";
import { AppShell } from "@/components/shell/app-shell";
import { PARTNER_NAV } from "@/components/shell/nav-config";
import { Skeleton } from "@/components/ui/skeleton";
import { errorMessage } from "@/lib/errors";
import { type PartnerCtx, usePartnerContext } from "@/lib/queries";

// Partner surface shell (ADR-062). Resolves the partner context once and shares it with the
// child routes via Outlet context, so each screen stays thin. Security is server-side (ADR-014).
export interface PartnerOutletContext {
  partner: PartnerCtx;
}

export default function PartnerLayout() {
  return (
    <RoleGate
      allow={["partner_admin", "partner_member", "admin", "super_admin"]}
    >
      <PartnerShell />
    </RoleGate>
  );
}

function PartnerShell() {
  const context = usePartnerContext();
  const partner = context.data?.[0] ?? null;
  const noPartner = context.isSuccess && (context.data?.length ?? 0) === 0;

  return (
    <AppShell surface="partner" title="NewHere — Partenaire" nav={PARTNER_NAV}>
      {context.isError ? (
        <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {errorMessage(context.error as unknown)}
        </p>
      ) : noPartner ? (
        <p className="text-sm text-muted-foreground">
          Aucun partenaire associé à ce compte. Demande à un admin (ou
          <code> make dev-partner EMAIL=&lt;ton-email&gt; </code>).
        </p>
      ) : partner ? (
        <Outlet context={{ partner } satisfies PartnerOutletContext} />
      ) : (
        <Skeleton className="h-32 w-full" />
      )}
    </AppShell>
  );
}
