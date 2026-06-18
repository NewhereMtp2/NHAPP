import { Link } from "react-router";

import { PublisherBadge } from "@/components/publisher-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { EventSummary } from "@/lib/queries";

// Member-facing event row (browse + register), used on the discovery screen.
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
    <Card className="flex items-center justify-between gap-3 p-3 shadow-sm">
      <div className="flex items-center gap-3 text-sm">
        {event.cover_url && (
          <img
            src={event.cover_url}
            alt=""
            className="size-12 shrink-0 rounded-md object-cover"
            loading="lazy"
          />
        )}
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5">
            <Link
              to={`/app/events/${event.slug}`}
              className="font-serif text-lg leading-tight hover:underline"
            >
              {event.title}
            </Link>
            {event.is_featured && (
              <Badge className="border-transparent bg-brand/15 text-brand-ink">
                À la une
              </Badge>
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
      ) : !event.next_occurrence_start ? (
        <span className="shrink-0 text-xs text-muted-foreground">
          Plus de date à venir
        </span>
      ) : event.is_free ? (
        <Button size="sm" disabled={busy} onClick={() => onRegister(event)}>
          S'inscrire
        </Button>
      ) : (
        <Button size="sm" disabled={busy} onClick={() => onBuy(event)}>
          Acheter (test)
        </Button>
      )}
    </Card>
  );
}
