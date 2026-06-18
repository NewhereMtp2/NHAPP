import { Link, useParams } from "react-router";
import { toast } from "sonner";

import { PublisherBadge } from "@/components/publisher-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { errorMessage } from "@/lib/errors";
import { googleMapsUrl } from "@/lib/maps";
import {
  type MyRegistration,
  useBuyOccurrenceTicket,
  useCancelRegistration,
  useEventDetail,
  useMyRegistrations,
  useRegisterToOccurrence,
  useSetMatchable,
} from "@/lib/queries";

// Member event "show" page (ADR-067): full event + per-occurrence register/buy/cancel and the
// per-date matching opt-in. Reached from the event cards; resolves the date the user picks
// (instead of defaulting to the first upcoming occurrence).
export default function EventDetailRoute() {
  const { slug = "" } = useParams();
  const event = useEventDetail(slug);
  const registrations = useMyRegistrations();
  const register = useRegisterToOccurrence();
  const buy = useBuyOccurrenceTicket();
  const cancel = useCancelRegistration();
  const matchable = useSetMatchable();
  const busy = register.isPending || buy.isPending || cancel.isPending;

  const regByOcc = new Map<string, MyRegistration>(
    (registrations.data ?? []).map((r) => [r.occurrence_id, r]),
  );

  if (event.isLoading)
    return <p className="text-sm text-muted-foreground">Chargement…</p>;
  if (event.error || !event.data)
    return (
      <div className="space-y-3">
        <p className="text-sm text-destructive">
          {event.error ? errorMessage(event.error) : "Événement introuvable."}
        </p>
        <Link to="/app" className="text-sm text-brand-ink hover:underline">
          ← Découvrir
        </Link>
      </div>
    );

  const e = event.data;
  const cover = e.images.find((i) => i.is_cover) ?? e.images[0];
  const priceLabel = e.is_free
    ? "Gratuit"
    : `${((e.price_cents ?? 0) / 100).toFixed(2)} ${e.currency ?? "EUR"}`;

  function doRegister(occId: string) {
    register.mutate(occId, {
      onSuccess: () => toast.success(`Inscription confirmée : ${e.title}.`),
      onError: (err) => toast.error(errorMessage(err)),
    });
  }
  function doBuy(occId: string) {
    buy.mutate(occId, { onError: (err) => toast.error(errorMessage(err)) });
  }
  function doCancel(occId: string) {
    cancel.mutate(occId, {
      onSuccess: () => toast.success("Inscription annulée."),
      onError: (err) => toast.error(errorMessage(err)),
    });
  }
  function toggleMatchable(occId: string, optIn: boolean) {
    matchable.mutate(
      { occurrenceId: occId, optIn },
      { onError: (err) => toast.error(errorMessage(err)) },
    );
  }

  return (
    <div className="space-y-6" data-testid="event-detail">
      <Link to="/app" className="text-sm text-brand-ink hover:underline">
        ← Découvrir
      </Link>

      <Card className="overflow-hidden">
        {cover && (
          <img src={cover.url} alt="" className="h-48 w-full object-cover" />
        )}
        <div className="space-y-3 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-serif text-3xl leading-none">{e.title}</h1>
            {e.is_featured && (
              <Badge className="border-transparent bg-brand/15 text-brand-ink">
                À la une
              </Badge>
            )}
          </div>
          <PublisherBadge publisher={e.publisher} />
          <p className="font-mono text-sm uppercase tracking-wide text-muted-foreground">
            {priceLabel}
          </p>
          {e.description && (
            <p className="text-sm text-foreground/90">{e.description}</p>
          )}
          {(e.venue_name || e.address) && (
            <a
              href={googleMapsUrl(e.address || e.venue_name || "")}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-sm text-brand-ink underline-offset-4 hover:underline"
            >
              <span aria-hidden>📍</span>
              {[e.venue_name, e.address].filter(Boolean).join(" — ")}
            </a>
          )}
        </div>
      </Card>

      <section className="space-y-3">
        <h2 className="font-serif text-2xl">Dates</h2>
        {e.occurrences.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Plus aucune date à venir pour cet événement.
          </p>
        )}
        {e.occurrences.map((o) => {
          const reg = regByOcc.get(o.id);
          return (
            <Card key={o.id} className="space-y-2 p-3 text-sm shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-medium">
                    {new Date(o.start_at).toLocaleString()}
                  </div>
                  <div className="text-muted-foreground">
                    {o.is_sold_out
                      ? "Complet"
                      : o.seats_remaining != null
                        ? `${o.seats_remaining} places restantes`
                        : "Places illimitées"}
                  </div>
                </div>
                {reg ? (
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary">Inscrit ✓</Badge>
                    {reg.access === "free" && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => doCancel(o.id)}
                      >
                        Annuler
                      </Button>
                    )}
                  </div>
                ) : o.is_sold_out ? (
                  <Button size="sm" disabled>
                    Complet
                  </Button>
                ) : e.is_free ? (
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() => doRegister(o.id)}
                  >
                    S'inscrire
                  </Button>
                ) : (
                  <Button size="sm" disabled={busy} onClick={() => doBuy(o.id)}>
                    Acheter (test)
                  </Button>
                )}
              </div>
              {reg && (
                <label className="flex items-center gap-2 text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={reg.is_matchable}
                    disabled={matchable.isPending}
                    onChange={(ev) => toggleMatchable(o.id, ev.target.checked)}
                  />
                  Apparaître dans les rencontres pour cette date
                </label>
              )}
            </Card>
          );
        })}
      </section>
    </div>
  );
}
