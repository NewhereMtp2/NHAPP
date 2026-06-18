import { useMemo } from "react";
import { toast } from "sonner";

import { EventCard } from "@/components/events/event-card";
import { Card } from "@/components/ui/card";
import { errorMessage } from "@/lib/errors";
import {
  type EventSummary,
  useBuyTicket,
  useEvents,
  useMyRegistrations,
  useRecommendations,
  useRegisterToEvent,
} from "@/lib/queries";

// Discovery (index): personalized recommendations + the full events list.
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
  const titleById = useMemo(
    () => Object.fromEntries((events.data ?? []).map((e) => [e.id, e.title])),
    [events.data],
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
    <div className="space-y-8">
      <section className="space-y-3">
        <h2 className="font-serif text-2xl">Recommandés pour vous</h2>
        {(recos.data ?? []).length === 0 && (
          <p className="text-sm text-muted-foreground">
            Aucune reco (définis ta ville/intérêts).
          </p>
        )}
        {(recos.data ?? []).map((r) => (
          <Card key={r.event_id} className="p-3 text-sm shadow-sm">
            <div className="font-serif text-lg leading-tight">
              {titleById[r.event_id] ?? r.event_id}
            </div>
            <div className="text-muted-foreground">{r.reason}</div>
          </Card>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="font-serif text-2xl">Événements</h2>
        {(events.data ?? []).map((e) => (
          <EventCard
            key={e.id}
            event={e}
            registered={registeredEventIds.has(e.id)}
            busy={busy}
            onRegister={doRegister}
            onBuy={doBuyTicket}
          />
        ))}
      </section>
    </div>
  );
}
