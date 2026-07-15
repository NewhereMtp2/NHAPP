import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiFetch } from "@/lib/api";
import type { Schemas } from "@/lib/api-schemas";
import { errorMessage } from "@/lib/errors";
import { googleMapsUrl } from "@/lib/maps";
import { usePublicCheckout, usePublicRegister } from "@/lib/queries";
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
      <h1 className="text-2xl font-semibold">{event.title}</h1>
      {event.description && (
        <p className="text-muted-foreground">{event.description}</p>
      )}
      <p className="text-sm">
        {event.is_free
          ? "Gratuit"
          : `${((event.price_cents ?? 0) / 100).toFixed(2)} ${event.currency ?? "EUR"}`}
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
            className="flex items-center justify-between gap-2 rounded-md border p-2"
          >
            <span>{new Date(o.start_at).toLocaleString()}</span>
            <Button
              size="sm"
              variant={selected === o.id ? "default" : "outline"}
              disabled={o.is_sold_out}
              onClick={() => setSelected(o.id)}
            >
              {o.is_sold_out ? "Complet" : "Choisir"}
            </Button>
          </li>
        ))}
      </ul>

      {/* NewHere sells its own and its partners' events here; an ingested one links out. */}
      {!event.is_registerable && (
        <p className="text-sm">
          {event.source_url ? (
            <a
              href={event.source_url}
              target="_blank"
              rel="noreferrer"
              className="text-primary underline underline-offset-4"
            >
              Inscription sur le site de l'organisateur
            </a>
          ) : (
            "Cet événement n'est pas géré par NewHere."
          )}
        </p>
      )}

      {event.is_registerable && selected && !done && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            submit(e.currentTarget);
          }}
        >
          <Input name="name" placeholder="Nom" required />
          <Input name="email" type="email" placeholder="Email" required />
          <Label
            htmlFor="pub-match-opt-in"
            className="flex items-center gap-2 text-sm font-normal"
          >
            <Checkbox id="pub-match-opt-in" name="match_opt_in" /> Apparaître
            dans la liste de rencontres
          </Label>
          <Button type="submit" disabled={action.isPending}>
            {event.is_free ? "S'inscrire" : "Acheter (test)"}
          </Button>
        </form>
      )}

      {done && (
        <p className="text-sm font-medium text-primary">
          {event.is_free ? "Inscription confirmée !" : "Billet réservé !"}
        </p>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </main>
  );
}
