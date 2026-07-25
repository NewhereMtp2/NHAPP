import { Link, useOutletContext } from "react-router";

import type { PartnerOutletContext } from "@/routes/partner/layout";

// Partner overview: identity + quick links into the partner workspace.
export default function PartnerDashboardRoute() {
  const { partner } = useOutletContext<PartnerOutletContext>();
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Partenaire :{" "}
        <span className="font-medium text-foreground">{partner.name}</span> (
        {partner.role})
      </p>
      <div className="flex flex-wrap gap-2">
        <Link
          to="events"
          className="rounded-md border p-3 text-sm hover:bg-accent"
        >
          Gérer mes événements →
        </Link>
        <Link
          to="offers"
          className="rounded-md border p-3 text-sm hover:bg-accent"
        >
          Gérer mes Services & Produits →
        </Link>
        <Link
          to="coupons"
          className="rounded-md border p-3 text-sm hover:bg-accent"
        >
          Coupons d'abonnement →
        </Link>
      </div>
    </div>
  );
}
