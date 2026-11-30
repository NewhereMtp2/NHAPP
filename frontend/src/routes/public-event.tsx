import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useTranslation } from "@/i18n";
import { apiFetch } from "@/lib/api";
import type { Schemas } from "@/lib/api-schemas";
import { errorMessage } from "@/lib/errors";
import { googleMapsUrl } from "@/lib/maps";
import { usePublicCheckout, usePublicRegister } from "@/lib/queries";
import { useFormat } from "@/lib/use-format";
import type { Route } from "./+types/public-event";

// Minimal embeddable widget (ADR-017): unauthenticated public event detail + anonymous
// registration. Designed to be rendered inside the corporate-site iframe.
type PublicEvent = Schemas["PublicEventDetail"];

export async function clientLoader({ params }: Route.ClientLoaderArgs) {
  return apiFetch<PublicEvent>(`/public/events/${params.slug}`);
}

export default function PublicEventWidget({
  loaderData,
}: Route.ComponentProps) {
  const { t } = useTranslation();
  const f = useFormat();
  const event = loaderData;
  const [selected, setSelected] = useState<string | null>(null);
  const registerMut = usePublicRegister();
  const checkoutMut = usePublicCheckout();
  const action = event.is_free ? registerMut : checkoutMut;
  const done = action.isSuccess;
  const error = action.error ? errorMessage(action.error) : null;

  function submit(form: HTMLFormElement) {
    if (!selected) return;
    const data = new FormData(form);
    action.mutate({
      occurrenceId: selected,
      name: String(data.get("name")),
      email: String(data.get("email")),
      match_opt_in: data.get("match_opt_in") === "on",
    });
  }

  return (
    <main className="mx-auto max-w-lg space-y-4 p-6">
      {/* The widget used to show a title and a form and no picture at all — the cover simply
          wasn't in the payload (client feedback 2026-08-17). */}
      {event.cover_url && (
        <img
          src={event.cover_url}
          alt={event.title}
          className="h-48 w-full rounded-xl bg-gradient-to-br from-brand to-brand-strong object-cover"
          width={640}
          height={192}
        />
      )}
      <h1 className="font-serif text-3xl leading-tight">{event.title}</h1>
      {event.description && (
        <p className="whitespace-pre-line text-muted-foreground">
          {event.description}
        </p>
      )}
      <p className="font-mono text-sm uppercase tracking-wide">
        {event.is_free
          ? t("price.free")
          : f.price(event.price_cents, event.currency)}
      </p>

      {(event.venue_name || event.address) && (
        <a
          href={googleMapsUrl(event.address || event.venue_name || "")}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-sm text-brand-ink underline-offset-4 hover:underline"
        >
          <span aria-hidden>📍</span>
          {[event.venue_name, event.address].filter(Boolean).join(" — ")}
        </a>
      )}

      <ul className="space-y-2">
        {event.occurrences.map((o) => (
          <li
            key={o.id}
            className="flex items-center justify-between gap-2 rounded-md border p-2 text-sm"
          >
            <span>{f.range(o.start_at, o.end_at)}</span>
            <Button
              size="sm"
              variant={selected === o.id ? "default" : "outline"}
              disabled={o.is_sold_out}
              onClick={() => setSelected(o.id)}
            >
              {o.is_sold_out
                ? t("event.detail.soldOut")
                : t("public.ticket.pickDate")}
            </Button>
          </li>
        ))}
      </ul>

      {/* NewHere sells its own and its partners' events here; an ingested one links out. */}
      {!event.is_registerable && (
        <Card className="space-y-2 p-3 text-sm">
          <p className="text-muted-foreground">
            {t("public.ticket.organizerOnly")}
          </p>
          {event.source_url && (
            <Button asChild size="sm">
              <a href={event.source_url} target="_blank" rel="noreferrer">
                {t("public.ticket.organizerLink")}
              </a>
            </Button>
          )}
        </Card>
      )}

      {event.is_registerable && selected && !done && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            submit(e.currentTarget);
          }}
        >
          <Input
            name="name"
            placeholder={t("public.ticket.name")}
            aria-label={t("public.ticket.name")}
            required
          />
          <Input
            name="email"
            type="email"
            placeholder={t("public.ticket.email")}
            aria-label={t("public.ticket.email")}
            required
          />
          <p className="text-xs text-muted-foreground">
            {t("public.ticket.emailHint")}
          </p>
          {/* The checkbox is the product's whole point and it had no explanation whatsoever
              (client feedback 2026-08-17). */}
          <Tooltip>
            <TooltipTrigger asChild>
              <Label
                htmlFor="pub-match-opt-in"
                className="flex w-fit cursor-help items-center gap-2 text-sm font-normal"
              >
                <Checkbox id="pub-match-opt-in" name="match_opt_in" />
                {t("public.ticket.matchOptIn")}
              </Label>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs">
              {t("public.ticket.matchOptInHint")}
            </TooltipContent>
          </Tooltip>
          <p className="text-xs text-muted-foreground">
            {t("public.ticket.matchOptInHint")}
          </p>
          <Button type="submit" disabled={action.isPending}>
            {event.is_free
              ? t("public.ticket.register")
              : t("public.ticket.buy")}
          </Button>
        </form>
      )}

      {done && (
        <p className="rounded-md bg-success/10 p-3 text-sm font-medium text-success">
          {t("public.ticket.done")}
        </p>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </main>
  );
}
