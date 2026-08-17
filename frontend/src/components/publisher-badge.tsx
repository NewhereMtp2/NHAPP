import { Link } from "react-router";

import { useTranslation } from "@/i18n";
import type { Publisher } from "@/lib/queries";

// Renders who published an event/offer (ADR-048): partner or NewHere, identically — logo (when
// available) + name. Links to the publisher's profile page (a partner page, or the NewHere brand
// page for first-party content). Set `linkable={false}` to render plain text. `curated` marks
// NewHere-ingested (scraped) content as "Sélectionné par NewHere" rather than authored by it.
export function PublisherBadge({
  publisher,
  linkable = true,
  curated = false,
}: {
  publisher: Publisher;
  linkable?: boolean;
  curated?: boolean;
}) {
  const { t } = useTranslation();
  const to = publisher.partner_id
    ? `/app/partners/${publisher.partner_id}`
    : "/app/newhere";

  const name = (
    <span
      className={
        publisher.is_first_party ? "font-medium text-foreground" : undefined
      }
    >
      {publisher.name}
    </span>
  );

  const inner = (
    <>
      {publisher.logo_url ? (
        <img
          src={publisher.logo_url}
          alt=""
          className="h-4 w-4 rounded-full object-cover"
          loading="lazy"
        />
      ) : null}
      {curated ? (
        <span>{t("publisher.curatedBy", { name: publisher.name })}</span>
      ) : (
        name
      )}
    </>
  );

  if (!linkable) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
        {inner}
      </span>
    );
  }
  return (
    <Link
      to={to}
      onClick={(e) => e.stopPropagation()}
      className="inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
    >
      {inner}
    </Link>
  );
}
