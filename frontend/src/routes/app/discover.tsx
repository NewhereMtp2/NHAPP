import { useMemo, useState } from "react";

import { EventCard } from "@/components/events/event-card";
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
  const [msg, setMsg] = useState<string | null>(null);
  const busy = register.isPending || buyTicket.isPending;

  const registeredEventIds = useMemo(
    () => new Set((registrations.data ?? []).map((r) => r.event_id)),
    [registrations.data],
  );
  const titleById = useMemo(
    () => Object.fromEntries((events.data ?? []).map((e) => [e.id, e.title])),
    [events.data],
  );

  const error = register.error ?? buyTicket.error ?? null;

  function doRegister(ev: EventSummary) {
    setMsg(null);
    register.mutate(ev.slug, {
      onSuccess: () => setMsg(`Inscription confirmée : ${ev.title}.`),
    });
  }
  function doBuyTicket(ev: EventSummary) {
    setMsg(null);
    buyTicket.mutate(ev.slug, {
      onSuccess: () => setMsg(`Billet acheté (test) : ${ev.title}.`),
    });
  }

  return (
    <div className="space-y-6">
      {msg && <p className="rounded-md bg-secondary p-2 text-sm">{msg}</p>}
      {error && (
        <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {errorMessage(error)}
        </p>
      )}

      <section className="space-y-2">
        <h2 className="font-semibold">Recommandés pour vous</h2>
        {(recos.data ?? []).length === 0 && (
          <p className="text-sm text-muted-foreground">
            Aucune reco (définis ta ville/intérêts).
          </p>
        )}
        {(recos.data ?? []).map((r) => (
          <div key={r.event_id} className="rounded-md border p-2 text-sm">
            <div className="font-medium">
              {titleById[r.event_id] ?? r.event_id}
            </div>
            <div className="text-muted-foreground">{r.reason}</div>
          </div>
        ))}
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Événements</h2>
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
