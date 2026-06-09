import { useState } from "react";

import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api";
import type { Route } from "./+types/public-event";

// Minimal embeddable widget (ADR-017): unauthenticated public event detail + anonymous
// registration. Designed to be rendered inside the corporate-site iframe.
interface PublicOccurrence {
  id: string;
  start_at: string;
  end_at: string | null;
  seats_remaining: number | null;
  is_sold_out: boolean;
}
interface PublicEvent {
  slug: string;
  title: string;
  description: string | null;
  venue_name: string | null;
  is_free: boolean;
  price_cents: number | null;
  currency: string | null;
  occurrences: PublicOccurrence[];
}

export async function clientLoader({ params }: Route.ClientLoaderArgs) {
  return apiFetch<PublicEvent>(`/public/events/${params.slug}`);
}

export default function PublicEventWidget({ loaderData }: Route.ComponentProps) {
  const event = loaderData;
  const [selected, setSelected] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function register(form: HTMLFormElement) {
    const data = new FormData(form);
    try {
      await apiFetch(`/public/occurrences/${selected}/register`, {
        method: "POST",
        body: JSON.stringify({
          name: data.get("name"),
          email: data.get("email"),
          match_opt_in: data.get("match_opt_in") === "on",
        }),
      });
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    }
  }

  return (
    <main className="mx-auto max-w-lg space-y-4 p-6">
      <h1 className="text-2xl font-semibold">{event.title}</h1>
      {event.description && <p className="text-muted-foreground">{event.description}</p>}
      <p className="text-sm">
        {event.is_free
          ? "Gratuit"
          : `${((event.price_cents ?? 0) / 100).toFixed(2)} ${event.currency ?? "EUR"}`}
      </p>

      <ul className="space-y-2">
        {event.occurrences.map((o) => (
          <li key={o.id} className="flex items-center justify-between gap-2 rounded-md border p-2">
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

      {selected && !done && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void register(e.currentTarget);
          }}
        >
          <input name="name" placeholder="Nom" required className="w-full rounded-md border p-2" />
          <input
            name="email"
            type="email"
            placeholder="Email"
            required
            className="w-full rounded-md border p-2"
          />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="match_opt_in" /> Apparaître dans la liste de rencontres
          </label>
          <Button type="submit">S'inscrire</Button>
        </form>
      )}

      {done && <p className="text-sm font-medium text-primary">Inscription confirmée !</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </main>
  );
}
