import { PublisherBadge } from "@/components/publisher-badge";
import { Button } from "@/components/ui/button";
import type { EventSummary } from "@/lib/queries";

// Member-facing event row (browse + register), used on the /app dashboard.
export function EventCard({
  event,
  registered,
  busy,
  onRegister,
}: {
  event: EventSummary;
  registered: boolean;
  busy: boolean;
  onRegister: (event: EventSummary) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-md border p-2">
      <div className="text-sm">
        <div className="font-medium">{event.title}</div>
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
      {registered ? (
        <Button size="sm" variant="secondary" disabled>
          Inscrit ✓
        </Button>
      ) : (
        <Button size="sm" disabled={busy} onClick={() => onRegister(event)}>
          S'inscrire
        </Button>
      )}
    </div>
  );
}
