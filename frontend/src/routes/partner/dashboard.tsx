import { Link, useOutletContext } from "react-router";

import { Card } from "@/components/ui/card";
import { useTranslation } from "@/i18n";
import type { PartnerOutletContext } from "@/routes/partner/layout";

// Partner overview: identity + quick links into the partner workspace.
export default function PartnerDashboardRoute() {
  const { t } = useTranslation();
  const { partner } = useOutletContext<PartnerOutletContext>();
  const links = [
    { to: "events", label: t("partner.events.title") },
    { to: "offers", label: t("partner.offers.title") },
    { to: "coupons", label: t("partner.coupons.title") },
    { to: "profile", label: t("partner.profile.title") },
  ];
  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-serif text-3xl leading-tight">{partner.name}</h1>
        <p className="text-sm text-muted-foreground">{partner.role}</p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {links.map((l) => (
          <Card key={l.to} className="p-0 shadow-sm transition hover:shadow-md">
            <Link to={l.to} className="block p-3 text-sm font-medium">
              {l.label} →
            </Link>
          </Card>
        ))}
      </div>
    </div>
  );
}
