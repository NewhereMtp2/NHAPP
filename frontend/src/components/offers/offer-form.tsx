import { Button } from "@/components/ui/button";
import { OFFER_TYPES } from "@/lib/constants";
import type { AdminCity } from "@/lib/queries";

// Uncontrolled, presentational offer-creation form. Owns its fields, parses FormData and calls
// onSubmit(values, reset); the parent owns the mutation + invalidation. Reused by the partner
// dashboard (partner's own city, no selector) and the admin NewHere surface (city selector).
export interface OfferFormValues {
  title: string;
  description: string | null;
  offer_type: string;
  ends_at: string | null; // ISO
  status: "draft" | "published";
  city_id?: string; // set only when a city selector is shown
  is_featured?: boolean; // set only when the featured toggle is shown (staff)
}

export function OfferForm({
  cities,
  withFeatured = false,
  submitting,
  submitLabel = "Créer l'offre",
  onSubmit,
}: {
  cities?: AdminCity[]; // provided → render a city selector
  withFeatured?: boolean; // staff-only "à la une" toggle (ADR-048)
  submitting: boolean;
  submitLabel?: string;
  onSubmit: (values: OfferFormValues, reset: () => void) => void;
}) {
  function handle(form: HTMLFormElement) {
    const data = new FormData(form);
    const endsLocal = String(data.get("ends_at") || "");
    onSubmit(
      {
        title: String(data.get("title")),
        description: String(data.get("description") || "") || null,
        offer_type: String(data.get("offer_type")),
        ends_at: endsLocal ? new Date(endsLocal).toISOString() : null,
        status: data.get("status") === "published" ? "published" : "draft",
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
          Type
          <select name="offer_type" className="rounded-md border p-1">
            {OFFER_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1">
          Fin
          <input
            type="datetime-local"
            name="ends_at"
            className="rounded-md border p-1"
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
