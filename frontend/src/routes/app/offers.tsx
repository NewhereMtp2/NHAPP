import { Tag } from "lucide-react";
import { useState } from "react";

import { OfferCard } from "@/components/offers/offer-card";
import { OfferRedeemDialog } from "@/components/offers/offer-redeem-dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { PageHeader } from "@/components/ui/page-header";
import { useTranslation } from "@/i18n";
import { type OfferSummary, useOffers } from "@/lib/queries";

// "Services & Produits": redeemable partner offers (ADR-048). Using one opens a modal
// (offer.md) that summarizes the benefit + lets the member confirm they used it.
export default function OffersRoute() {
  const { t } = useTranslation();
  const offers = useOffers();
  const [active, setActive] = useState<OfferSummary | null>(null);
  const list = offers.data ?? [];
  // Keep the open dialog's data fresh after a redeem invalidates the list.
  const current = active && (list.find((o) => o.id === active.id) ?? active);

  return (
    <section className="space-y-4">
      <PageHeader
        eyebrow={t("offers.eyebrow")}
        title={t("offers.title")}
        accent={t("offers.accent")}
        subtitle={t("offers.subtitle")}
      />
      {list.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Tag />
            </EmptyMedia>
            <EmptyTitle>{t("offers.empty.title")}</EmptyTitle>
            <EmptyDescription>{t("offers.empty.detail")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((o) => (
            <OfferCard key={o.id} offer={o} onUse={setActive} />
          ))}
        </div>
      )}

      <OfferRedeemDialog offer={current} onClose={() => setActive(null)} />
    </section>
  );
}
