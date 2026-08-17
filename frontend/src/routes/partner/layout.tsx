import { Store } from "lucide-react";
import { Link, Outlet } from "react-router";

import { RoleGate } from "@/components/role-gate";
import { AppShell } from "@/components/shell/app-shell";
import { PARTNER_NAV } from "@/components/shell/nav-config";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { useTranslation } from "@/i18n";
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
  const { t } = useTranslation();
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
        // This used to print `make dev-partner EMAIL=<ton-email>` — a Makefile target, on
        // screen, to a shopkeeper (client audit 2026-08-17).
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Store />
            </EmptyMedia>
            <EmptyTitle>{t("partner.noPartner.title")}</EmptyTitle>
            <EmptyDescription>{t("partner.noPartner.detail")}</EmptyDescription>
          </EmptyHeader>
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild size="sm">
              <a href="mailto:contact@newhere.fr">
                {t("partner.noPartner.contact")}
              </a>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link to="/app">{t("partner.backToApp")}</Link>
            </Button>
          </div>
        </Empty>
      ) : partner ? (
        <Outlet context={{ partner } satisfies PartnerOutletContext} />
      ) : (
        <Skeleton className="h-32 w-full" />
      )}
    </AppShell>
  );
}
