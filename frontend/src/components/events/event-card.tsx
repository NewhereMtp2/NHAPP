import { PublisherBadge } from "@/components/publisher-badge";
import { Button } from "@/components/ui/button";
import type { EventSummary } from "@/lib/queries";

// Member-facing event row (browse + register), used on the /app dashboard.
export function EventCard({
  event,
  registered,
  busy,
  onRegister,
  onBuy,
}: {
  event: EventSummary;
  registered: boolean;
  busy: boolean;
  onRegister: (event: EventSummary) => void;
  onBuy: (event: EventSummary) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-md border p-2">
      <div className="flex items-center gap-2 text-sm">
        {event.cover_url && (
          <img
            src={event.cover_url}
            alt=""
            className="h-12 w-12 shrink-0 rounded-md object-cover"
            loading="lazy"
          />
        )}
        <div>
          <div className="flex items-center gap-1.5 font-medium">
            {event.title}
            {event.is_featured && (
              <span className="rounded bg-primary/10 px-1.5 py-0.5 text-xs font-normal text-primary">
                À la une
              </span>
            )}
          </div>
          <div className="text-muted-foreground">
            {event.is_free
              ? "Gratuit"
              : `${((event.price_cents ?? 0) / 100).toFixed(2)} €`}
            {event.next_occurrence_start
              ? ` · ${new Date(event.next_occurrence_start).toLocaleString()}`
              : ""}
          </div>
          <PublisherBadge publisher={event.publisher} />
        </div>
      </div>
      {registered ? (
        <Button size="sm" variant="secondary" disabled>
          Inscrit ✓
        </Button>
      ) : event.is_free ? (
        <Button size="sm" disabled={busy} onClick={() => onRegister(event)}>
          S'inscrire
        </Button>
      ) : (
        <Button size="sm" disabled={busy} onClick={() => onBuy(event)}>
          Acheter (test)
        </Button>
      )}
    </div>
  );
}
