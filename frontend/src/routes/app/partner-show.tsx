import { useParams } from "react-router";

import { PublisherContent } from "@/components/publisher/publisher-content";
import { BackLink } from "@/components/ui/back-link";
import { PublisherHeader } from "@/components/publisher/publisher-header";
import { Skeleton } from "@/components/ui/skeleton";
import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import {
  useFilteredEvents,
  usePublicPartner,
  usePublisherOffers,
} from "@/lib/queries";

// Public partner profile page (ADR-048): the partner's identity + their published content.
export default function PartnerShowRoute() {
  const { t } = useTranslation();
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
            : t("error.partner_not_found")}
        </p>
        <BackLink />
      </div>
    );

  const p = partner.data;
  return (
    <div className="space-y-6">
      <BackLink />
      <PublisherHeader
        eyebrow={t("nav.admin.partners")}
        name={p.name}
        logoUrl={p.logo_url}
        description={p.description}
        address={p.address}
        websiteUrl={p.website_url}
        instagram={p.instagram}
        facebook={p.facebook}
        linkedin={p.linkedin}
        languages={p.languages}
        keywords={p.keywords}
        terms={p.terms}
        contactEmail={p.contact_email}
        contactPhone={p.contact_phone}
      />
      <PublisherContent events={events.data ?? []} offers={offers.data ?? []} />
    </div>
  );
}
