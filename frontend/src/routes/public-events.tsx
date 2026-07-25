import { useState } from "react";
import { Link } from "react-router";

import { EmbedEmpty, EmbedFrame, EmbedPager } from "@/components/public/embed";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select-field";
import { Skeleton } from "@/components/ui/skeleton";
import { errorMessage } from "@/lib/errors";
import { formatPrice, memberPriceCents } from "@/lib/pricing";
import {
  type PublicEventCard,
  usePublicCategories,
  usePublicEvents,
} from "@/lib/queries";

const PAGE_SIZE = 12;

// Embeddable upcoming-events list for the corporate site (ADR-077). Unauthenticated: everything
// here must work with no session, inside an iframe. Registration still happens on the per-event
// widget (/public/events/:slug), which this list links to.
export default function PublicEventsWidget() {
  const [offset, setOffset] = useState(0);
  const [category, setCategory] = useState("all");
  const [price, setPrice] = useState("all");
  const [q, setQ] = useState("");

  const categories = usePublicCategories();
  const page = usePublicEvents(
    {
      category: category === "all" ? undefined : category,
      isFree: price === "all" ? undefined : price === "free",
      q,
    },
    PAGE_SIZE,
    offset,
  );

  // Any filter change restarts paging: keeping an offset from a longer result set would land
  // the visitor on an empty page.
  function filter(apply: () => void) {
    apply();
    setOffset(0);
  }

  const items = page.data?.items ?? [];

  return (
    <EmbedFrame
      title="Les événements à venir"
      intro="Réservez votre place en quelques secondes, avec ou sans compte."
    >
      <div className="flex flex-wrap items-end gap-2">
        <Input
          value={q}
          onChange={(e) => filter(() => setQ(e.target.value))}
          placeholder="Rechercher un événement…"
          aria-label="Rechercher un événement"
          className="max-w-xs"
        />
        <SelectField
          name="category"
          ariaLabel="Catégorie"
          defaultValue="all"
          onValueChange={(v) => filter(() => setCategory(v))}
          options={[
            { value: "all", label: "Toutes les catégories" },
            ...(categories.data ?? []).map((c) => ({
              value: c.slug,
              label: c.label,
            })),
          ]}
        />
        <SelectField
          name="price"
          ariaLabel="Tarif"
          defaultValue="all"
          onValueChange={(v) => filter(() => setPrice(v))}
          options={[
            { value: "all", label: "Tous les tarifs" },
            { value: "free", label: "Gratuit" },
            { value: "paid", label: "Payant" },
          ]}
        />
      </div>

      {page.error && (
        <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {errorMessage(page.error)}
        </p>
      )}

      {page.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-64 w-full rounded-xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmbedEmpty message="Aucun événement ne correspond à votre recherche." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((e) => (
            <PublicEventTile key={e.slug} event={e} />
          ))}
        </div>
      )}

      <EmbedPager
        total={page.data?.total ?? 0}
        limit={PAGE_SIZE}
        offset={offset}
        onOffset={setOffset}
      />
    </EmbedFrame>
  );
}

function PublicEventTile({ event }: { event: PublicEventCard }) {
  const memberCents = event.is_free
    ? null
    : memberPriceCents(event.price_cents, event.member_discount_pct);
  const priceLabel = event.is_free
    ? "Gratuit"
    : formatPrice(event.price_cents, event.currency);
  const date = event.next_occurrence_start
    ? new Date(event.next_occurrence_start).toLocaleString(undefined, {
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  return (
    <Card className="overflow-hidden shadow-sm transition hover:shadow-md">
      <Link
        to={`/public/events/${event.slug}`}
        className="relative block h-40 w-full"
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
          <div className="flex h-full w-full items-end bg-gradient-to-br from-brand to-brand-strong p-3">
            <span className="line-clamp-2 font-serif text-xl leading-tight text-background">
              {event.title}
            </span>
          </div>
        )}
        <span className="absolute right-3 top-3 rounded-full bg-foreground/55 px-2.5 py-1 font-mono text-[11px] text-background backdrop-blur-sm">
          {priceLabel}
        </span>
      </Link>

      <div className="space-y-1.5 p-3">
        <p className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
          {[date, event.venue_name].filter(Boolean).join(" · ")}
        </p>
        <Link
          to={`/public/events/${event.slug}`}
          className="block font-serif text-xl leading-tight tracking-tight hover:underline"
        >
          {event.title}
        </Link>
        {/* The whole point of carrying the facial price out here: showing a non-member what a
            membership would save them (ADR-075). */}
        {memberCents != null && (
          <p className="text-sm">
            <span className="rounded-full bg-brand px-2 py-0.5 font-mono text-[11px] uppercase tracking-wide text-brand-foreground">
              −{event.member_discount_pct}% abonné·es
            </span>{" "}
            <span className="text-muted-foreground">
              soit {formatPrice(memberCents, event.currency)}
            </span>
          </p>
        )}
        {event.publisher_name && (
          <p className="text-xs text-muted-foreground">
            Par {event.publisher_name}
          </p>
        )}
      </div>
    </Card>
  );
}
