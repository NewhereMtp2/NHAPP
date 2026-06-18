import { CalendarDays, ImageIcon } from "lucide-react";
import { Link } from "react-router";

import { PublisherBadge } from "@/components/publisher-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { EventSummary } from "@/lib/queries";

function prettySlug(slug: string): string {
  const s = slug.replace(/-/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// Member-facing event card (browse + register + voir), used on discovery and the events finder.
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
  const priceLabel = event.is_free
    ? "Gratuit"
    : `${((event.price_cents ?? 0) / 100).toFixed(2)} €`;
  const noDate = !event.next_occurrence_start;

  return (
    <Card className="overflow-hidden shadow-sm transition hover:shadow-md">
      <div className="flex gap-3 p-3">
        <Link
          to={`/app/events/${event.slug}`}
          className="size-20 shrink-0 overflow-hidden rounded-lg border bg-secondary"
          aria-label={`Voir ${event.title}`}
        >
          {event.cover_url ? (
            <img
              src={event.cover_url}
              alt=""
              className="h-full w-full object-cover"
              loading="lazy"
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-muted-foreground">
              <ImageIcon className="size-6" />
            </span>
          )}
        </Link>

        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              to={`/app/events/${event.slug}`}
              className="truncate font-serif text-lg leading-tight hover:underline"
            >
              {event.title}
            </Link>
            {event.is_featured && (
              <Badge className="border-transparent bg-brand/15 text-brand-ink">
                À la une
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant={event.is_free ? "secondary" : "default"}>
              {priceLabel}
            </Badge>
            {event.primary_category_slug && (
              <Badge variant="outline" className="font-normal">
                {prettySlug(event.primary_category_slug)}
              </Badge>
            )}
          </div>

          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <CalendarDays className="size-3.5 shrink-0" />
            {event.next_occurrence_start
              ? new Date(event.next_occurrence_start).toLocaleString(undefined, {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "Plus de date à venir"}
          </p>
          <PublisherBadge publisher={event.publisher} />
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 border-t bg-secondary/30 px-3 py-2">
        <Button asChild size="sm" variant="ghost">
          <Link to={`/app/events/${event.slug}`}>Voir</Link>
        </Button>
        {registered ? (
          <Button size="sm" variant="secondary" disabled>
            Inscrit ✓
          </Button>
        ) : noDate ? (
          <Button size="sm" disabled>
            Indisponible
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
    </Card>
  );
}
