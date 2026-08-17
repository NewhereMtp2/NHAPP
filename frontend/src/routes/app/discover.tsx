import { Compass, Sparkles } from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

import { EventCard } from "@/components/events/event-card";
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
  useBuyTicket,
  useMyRegistrations,
  useRecommendations,
  useRegisterToEvent,
} from "@/lib/queries";

// Discovery (index): personalized recommendations only. Browsing the full catalog + filters lives
// under the Événements tab (user.md).
export default function DiscoverRoute() {
  const { t } = useTranslation();
  const recos = useRecommendations();
  const registrations = useMyRegistrations();
  const register = useRegisterToEvent();
  const buyTicket = useBuyTicket();
  const busy = register.isPending || buyTicket.isPending;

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
      onSuccess: () => toast.success(t("event.toast.registered", { title: ev.title })),
      onError: (e) => toast.error(errorMessage(e)),
    });
  }
  function doBuyTicket(ev: EventSummary) {
    buyTicket.mutate(ev.slug, {
      onSuccess: () => toast.success(t("event.toast.bought", { title: ev.title })),
      onError: (e) => toast.error(errorMessage(e)),
    });
  }

  return (
    <div className="space-y-5">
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
                onBuy={doBuyTicket}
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
    </div>
  );
}
