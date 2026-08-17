import { Link } from "react-router";

import { PublisherContent } from "@/components/publisher/publisher-content";
import { PublisherHeader } from "@/components/publisher/publisher-header";
import { Skeleton } from "@/components/ui/skeleton";
import { useTranslation } from "@/i18n";
import { useBrand, useFilteredEvents, usePublisherOffers } from "@/lib/queries";

// The NewHere first-party brand page (ADR-048): brand identity + its own events & offers.
export default function NewhereShowRoute() {
  const { t } = useTranslation();
  const brand = useBrand();
  const events = useFilteredEvents({ firstParty: true });
  const offers = usePublisherOffers({ firstParty: true });

  return (
    <div className="space-y-6">
      <Link to="/app" className="text-sm text-brand-ink hover:underline">
        {t("event.detail.back")}
      </Link>
      {brand.data ? (
        <PublisherHeader
          eyebrow={t("brand.official")}
          name={brand.data.name}
          logoUrl={brand.data.logo_url}
          websiteUrl={brand.data.website_url}
          description={t("brand.description")}
          isBrand
        />
      ) : (
        <Skeleton className="h-32 w-full rounded-xl" />
      )}
      <PublisherContent events={events.data ?? []} offers={offers.data ?? []} />
    </div>
  );
}
