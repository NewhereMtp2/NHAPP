import { useState } from "react";

import { Button } from "@/components/ui/button";
import type { AdminCity, Category } from "@/lib/queries";

// Uncontrolled, presentational event-creation form. Owns its fields, parses FormData and calls
// onSubmit(values, reset); the parent owns the mutation + query invalidation. Reused by the
// partner dashboard (with recurrence, partner's own city) and the admin NewHere surface (with a
// city selector, no recurrence).
export interface EventFormValues {
  title: string;
  description: string | null;
  category_slugs: string[];
  primary_category_slug: string;
  start_at: string; // ISO
  is_free: boolean;
  price_cents: number | null;
  currency: string | null;
  capacity: number | null;
  status: string;
  recurrence_type: string;
  city_id?: string; // set only when a city selector is shown
  is_featured?: boolean; // set only when the featured toggle is shown (staff)
}

export function EventForm({
  categories,
  cities,
  withRecurrence = false,
  withFeatured = false,
  submitting,
  submitLabel = "Créer",
  onSubmit,
}: {
  categories: Category[];
  cities?: AdminCity[]; // provided → render a city selector
  withRecurrence?: boolean;
  withFeatured?: boolean; // staff-only "à la une" toggle (ADR-048)
  submitting: boolean;
  submitLabel?: string;
  onSubmit: (values: EventFormValues, reset: () => void) => void;
}) {
  const [error, setError] = useState<string | null>(null);

  function handle(form: HTMLFormElement) {
    const data = new FormData(form);
    const slugs = data.getAll("cat").map(String);
    if (slugs.length === 0) {
      setError("Sélectionne au moins une catégorie.");
      return;
    }
    setError(null);
    const isFree = data.get("is_free") === "on";
    onSubmit(
      {
        title: String(data.get("title")),
        description: String(data.get("description") || "") || null,
        category_slugs: slugs,
        primary_category_slug: slugs[0],
        start_at: new Date(String(data.get("start_at"))).toISOString(),
        is_free: isFree,
        price_cents: isFree
          ? null
          : Math.round(Number(data.get("price") || 0) * 100),
        currency: isFree ? null : "eur",
        capacity: data.get("capacity") ? Number(data.get("capacity")) : null,
        status: String(data.get("status")),
        recurrence_type: withRecurrence
          ? String(data.get("recurrence_type"))
          : "none",
        city_id: cities ? String(data.get("city_id")) : undefined,
        is_featured: withFeatured ? data.get("featured") === "on" : undefined,
      },
      () => form.reset(),
    );
  }

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        handle(e.currentTarget);
      }}
    >
      <input
        name="title"
        placeholder="Titre"
        required
        className="w-full rounded-md border p-2"
      />
      <textarea
        name="description"
        placeholder="Description"
        className="w-full rounded-md border p-2"
      />
      <div className="flex flex-wrap gap-2 text-sm">
        {categories.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Aucune catégorie disponible (lancer le seed ?).
          </p>
        )}
        {categories.map((c) => (
          <label
            key={c.slug}
            className="flex items-center gap-1 rounded-md border px-2 py-1"
          >
            <input type="checkbox" name="cat" value={c.slug} /> {c.label}
          </label>
        ))}
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap items-center gap-3 text-sm">
        {cities && (
          <select name="city_id" required className="rounded-md border p-1">
            <option value="">Ville…</option>
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
        <label className="flex items-center gap-1">
          Date
          <input
            type="datetime-local"
            name="start_at"
            required
            className="rounded-md border p-1"
          />
        </label>
        {withRecurrence && (
          <label className="flex items-center gap-1">
            Récurrence
            <select name="recurrence_type" className="rounded-md border p-1">
              <option value="none">Aucune</option>
              <option value="weekly">Hebdo</option>
              <option value="monthly">Mensuel</option>
            </select>
          </label>
        )}
        <label className="flex items-center gap-1">
          Capacité
          <input
            type="number"
            name="capacity"
            min="1"
            placeholder="∞"
            className="w-20 rounded-md border p-1"
          />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-1">
          <input type="checkbox" name="is_free" defaultChecked /> Gratuit
        </label>
        <label className="flex items-center gap-1">
          Prix (€)
          <input
            type="number"
            name="price"
            min="0"
            step="0.01"
            className="w-24 rounded-md border p-1"
          />
        </label>
        <label className="flex items-center gap-1">
          Statut
          <select name="status" className="rounded-md border p-1">
            <option value="draft">Brouillon</option>
            <option value="published">Publié</option>
          </select>
        </label>
        {withFeatured && (
          <label className="flex items-center gap-1">
            <input type="checkbox" name="featured" /> À la une
          </label>
        )}
      </div>
      <Button type="submit" disabled={submitting}>
        {submitLabel}
      </Button>
    </form>
  );
}
