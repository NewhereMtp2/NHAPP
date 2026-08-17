import { CalendarDays, Tag } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { EventCard } from "@/components/events/event-card";
import { OfferCard } from "@/components/offers/offer-card";
import { OfferRedeemDialog } from "@/components/offers/offer-redeem-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import {
  type EventSummary,
  type OfferSummary,
  useBuyTicket,
  useMyRegistrations,
  useRegisterToEvent,
} from "@/lib/queries";

// The events + offers a publisher (partner or NewHere) has published, with the standard
// register/buy + offer-redeem wiring. Reused by the partner show page + the NewHere brand page.
export function PublisherContent({
  events,
  offers,
}: {
  events: EventSummary[];
  offers: OfferSummary[];
}) {
  const { t } = useTranslation();
  const registrations = useMyRegistrations();
  const register = useRegisterToEvent();
  const buyTicket = useBuyTicket();
  const [activeOffer, setActiveOffer] = useState<OfferSummary | null>(null);
  const busy = register.isPending || buyTicket.isPending;

  const registeredEventIds = useMemo(
    () => new Set((registrations.data ?? []).map((r) => r.event_id)),
    [registrations.data],
  );
  const currentOffer =
    activeOffer && (offers.find((o) => o.id === activeOffer.id) ?? activeOffer);

  function doRegister(ev: EventSummary) {
    register.mutate(ev.slug, {
      onSuccess: () => toast.success(t("event.toast.registered", { title: ev.title })),
      onError: (e) => toast.error(errorMessage(e)),
    });
  }
  function doBuy(ev: EventSummary) {
    buyTicket.mutate(ev.slug, {
      onSuccess: () => toast.success(t("event.toast.bought", { title: ev.title })),
      onError: (e) => toast.error(errorMessage(e)),
    });
  }

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="font-serif text-2xl">{t("publisher.events")}</h2>
        {events.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            title={t("publisher.noEvents")}
            description={t("publisher.noEventsHint")}
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((e) => (
              <EventCard
                key={e.id}
                event={e}
                registered={registeredEventIds.has(e.id)}
                busy={busy}
                onRegister={doRegister}
                onBuy={doBuy}
              />
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-serif text-2xl">{t("publisher.offers")}</h2>
        {offers.length === 0 ? (
          <EmptyState
            icon={Tag}
            title={t("publisher.noOffers")}
            description={t("publisher.noOffersHint")}
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {offers.map((o) => (
              <OfferCard key={o.id} offer={o} onUse={setActiveOffer} />
            ))}
          </div>
        )}
      </section>

      <OfferRedeemDialog
        offer={currentOffer}
        onClose={() => setActiveOffer(null)}
      />
    </div>
  );
}
