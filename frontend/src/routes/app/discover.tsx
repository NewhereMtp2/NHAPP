import { Compass, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

import { EventCard } from "@/components/events/event-card";
import { useTicketPurchase } from "@/components/events/use-ticket-purchase";
import { OfferCard } from "@/components/offers/offer-card";
import { OnboardingBanner } from "@/components/onboarding/arrival-card";
import { OfferRedeemDialog } from "@/components/offers/offer-redeem-dialog";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { PageHeader } from "@/components/ui/page-header";
import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import {
  type EventSummary,
  type OfferSummary,
  useMyRegistrations,
  useOfferRecommendations,
  useRecommendations,
  useRegisterToEvent,
} from "@/lib/queries";

// Discovery (index): personalized recommendations only — events AND Services & produits, both
// matched to the member's interests (ADR-090). Browsing the full catalog + filters lives
// under the Événements tab (user.md).
export default function DiscoverRoute() {
  const { t } = useTranslation();
  const recos = useRecommendations();
  const offerRecos = useOfferRecommendations();
  const offers = (offerRecos.data ?? []).map((r) => r.summary);
  const [activeOffer, setActiveOffer] = useState<OfferSummary | null>(null);
  const currentOffer =
    activeOffer && (offers.find((o) => o.id === activeOffer.id) ?? activeOffer);
  const registrations = useMyRegistrations();
  const register = useRegisterToEvent();
  const purchase = useTicketPurchase();
  const busy = register.isPending || purchase.pending;

  const registeredEventIds = useMemo(
    () => new Set((registrations.data ?? []).map((r) => r.event_id)),
    [registrations.data],
  );

  // Each recommendation carries its full card summary (ADR-074), so no cross-reference with the
  // paginated catalog list is needed — a recommended event is never dropped for being off-page.
  const recommended = (recos.data ?? []).map((r) => ({
    summary: r.summary,
    reason: r.reason,
  }));

  function doRegister(ev: EventSummary) {
    register.mutate(ev.slug, {
      onSuccess: () =>
        toast.success(t("event.toast.registered", { title: ev.title })),
      onError: (e) => toast.error(errorMessage(e)),
    });
  }
  return (
    <div className="space-y-5">
      <OnboardingBanner />
      <PageHeader
        eyebrow="Montpellier"
        title={t("discover.title")}
        accent={t("discover.accent")}
        subtitle={t("discover.subtitle")}
      >
        <Button asChild size="sm" variant="ghost" className="shrink-0">
          <Link to="/app/registrations">{t("discover.find")}</Link>
        </Button>
      </PageHeader>

      <h2 className="font-serif text-2xl">{t("beta.discover.events")}</h2>
      {recommended.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Sparkles />
            </EmptyMedia>
            <EmptyTitle>{t("discover.empty.title")}</EmptyTitle>
            <EmptyDescription>{t("discover.empty.detail")}</EmptyDescription>
          </EmptyHeader>
          <Button asChild variant="outline" size="sm">
            <Link to="/app/registrations">
              <Compass className="mr-1.5 size-4" /> {t("discover.empty.browse")}
            </Link>
          </Button>
        </Empty>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {recommended.map(({ summary, reason }) => (
            <div key={summary.id} className="space-y-1">
              <EventCard
                event={summary}
                registered={registeredEventIds.has(summary.id)}
                busy={busy}
                onRegister={doRegister}
                onBuy={purchase.start}
              />
              {reason && (
                <p className="px-1 text-xs text-muted-foreground">
                  <Sparkles className="mr-1 inline size-3 text-brand-ink" />
                  {reason}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
      {offers.length > 0 && (
        <section className="space-y-3 pt-2">
          <div className="flex items-end justify-between gap-2">
            <h2 className="font-serif text-2xl">{t("beta.discover.offers")}</h2>
            <Button asChild size="sm" variant="ghost" className="shrink-0">
              <Link to="/app/offers">{t("beta.discover.allOffers")}</Link>
            </Button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(offerRecos.data ?? []).map(({ summary, reason }) => (
              <div key={summary.id} className="space-y-1">
                <OfferCard offer={summary} onUse={setActiveOffer} />
                {reason && (
                  <p className="px-1 text-xs text-muted-foreground">
                    <Sparkles className="mr-1 inline size-3 text-brand-ink" />
                    {reason}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
      <OfferRedeemDialog
        offer={currentOffer}
        onClose={() => setActiveOffer(null)}
      />
      {purchase.dialog}
    </div>
  );
}
