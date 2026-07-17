import { Link, useParams } from "react-router";

import { PublisherContent } from "@/components/publisher/publisher-content";
import { PublisherHeader } from "@/components/publisher/publisher-header";
import { Skeleton } from "@/components/ui/skeleton";
import { errorMessage } from "@/lib/errors";
import {
  useFilteredEvents,
  usePublicPartner,
  usePublisherOffers,
} from "@/lib/queries";

// Public partner profile page (ADR-048): the partner's identity + their published content.
export default function PartnerShowRoute() {
  const { id = "" } = useParams();
  const partner = usePublicPartner(id);
  const events = useFilteredEvents({ partnerId: id });
  const offers = usePublisherOffers({ partnerId: id });

  if (partner.isLoading)
    return (
      <div className="space-y-3">
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-24 w-full rounded-xl" />
      </div>
    );
  if (partner.error || !partner.data)
    return (
      <div className="space-y-3">
        <p className="text-sm text-destructive">
          {partner.error
            ? errorMessage(partner.error)
            : "Partenaire introuvable."}
        </p>
        <Link to="/app" className="text-sm text-brand-ink hover:underline">
          ← Découvrir
        </Link>
      </div>
    );

  const p = partner.data;
  return (
    <div className="space-y-6">
      <Link to="/app" className="text-sm text-brand-ink hover:underline">
        ← Découvrir
      </Link>
      <PublisherHeader
        eyebrow="Partenaire"
        name={p.name}
        logoUrl={p.logo_url}
        description={p.description}
        address={p.address}
        websiteUrl={p.website_url}
        instagram={p.instagram}
        facebook={p.facebook}
        linkedin={p.linkedin}
        languages={p.languages}
      />
      <PublisherContent events={events.data ?? []} offers={offers.data ?? []} />
    </div>
  );
}
