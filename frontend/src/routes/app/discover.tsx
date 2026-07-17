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
import { errorMessage } from "@/lib/errors";
import {
  type EventSummary,
  useBuyTicket,
  useEvents,
  useMyRegistrations,
  useRecommendations,
  useRegisterToEvent,
} from "@/lib/queries";

// Discovery (index): personalized recommendations only. Browsing the full catalog + filters lives
// under the Événements tab (user.md).
export default function DiscoverRoute() {
  const events = useEvents();
  const recos = useRecommendations();
  const registrations = useMyRegistrations();
  const register = useRegisterToEvent();
  const buyTicket = useBuyTicket();
  const busy = register.isPending || buyTicket.isPending;

  const registeredEventIds = useMemo(
    () => new Set((registrations.data ?? []).map((r) => r.event_id)),
    [registrations.data],
  );
  const summaryById = useMemo(
    () => new Map((events.data ?? []).map((e) => [e.id, e])),
    [events.data],
  );

  // Pair each recommendation with its full summary (for the card) + keep the reason.
  const recommended = (recos.data ?? [])
    .map((r) => ({ summary: summaryById.get(r.event_id), reason: r.reason }))
    .filter((x): x is { summary: EventSummary; reason: string } =>
      Boolean(x.summary),
    );

  function doRegister(ev: EventSummary) {
    register.mutate(ev.slug, {
      onSuccess: () => toast.success(`Inscription confirmée : ${ev.title}.`),
      onError: (e) => toast.error(errorMessage(e)),
    });
  }
  function doBuyTicket(ev: EventSummary) {
    buyTicket.mutate(ev.slug, {
      onSuccess: () => toast.success(`Billet acheté (test) : ${ev.title}.`),
      onError: (e) => toast.error(errorMessage(e)),
    });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Montpellier"
        title="Rien que"
        accent="pour toi"
        subtitle="Une sélection d'événements d'après tes centres d'intérêt."
      >
        <Button asChild size="sm" variant="ghost" className="shrink-0">
          <Link to="/app/registrations">Trouver →</Link>
        </Button>
      </PageHeader>

      {recommended.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Sparkles />
            </EmptyMedia>
            <EmptyTitle>Pas encore de recommandation</EmptyTitle>
            <EmptyDescription>
              Renseigne tes centres d'intérêt dans ton profil pour des suggestions
              sur mesure — ou explore tous les événements.
            </EmptyDescription>
          </EmptyHeader>
          <Button asChild variant="outline" size="sm">
            <Link to="/app/registrations">
              <Compass className="mr-1.5 size-4" /> Explorer les événements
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
