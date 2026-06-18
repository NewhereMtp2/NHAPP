import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectField } from "@/components/ui/select-field";
import { Textarea } from "@/components/ui/textarea";
import { OFFER_TYPES } from "@/lib/constants";
import type { AdminCity } from "@/lib/queries";

// Uncontrolled, presentational offer form (create + edit). Owns its fields, parses FormData and
// calls onSubmit(values, reset); the parent owns the mutation + invalidation. Reused by the partner
// dashboard and the admin NewHere surface. shadcn inputs keep the FormData contract; the Select
// mirrors its value into a hidden input.
export interface OfferFormValues {
  title: string;
  description: string | null;
  offer_type: string;
  ends_at: string | null; // ISO
  status: "draft" | "published";
  city_id?: string; // set only when a city selector is shown
  is_featured?: boolean; // set only when the featured toggle is shown (staff)
  coverFile?: File | null; // selected cover image (uploaded by the parent after create/update)
}

// ISO → value for a <input type="datetime-local"> (local time, minute precision).
function isoToLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}`;
}

export function OfferForm({
  cities,
  withFeatured = false,
  withCover = false,
  initialCoverUrl,
  submitting,
  submitLabel = "Créer l'offre",
  initialValues,
  onSubmit,
}: {
  cities?: AdminCity[]; // provided → render a city selector
  withFeatured?: boolean; // staff-only "à la une" toggle (ADR-048)
  withCover?: boolean; // render a cover-image picker (uploaded by the parent after save)
  initialCoverUrl?: string | null; // current cover preview (edit)
  submitting: boolean;
  submitLabel?: string;
  initialValues?: Partial<OfferFormValues>;
  onSubmit: (values: OfferFormValues, reset: () => void) => void;
}) {
  const [error, setError] = useState<string | null>(null);

  function handle(form: HTMLFormElement) {
    const data = new FormData(form);
    const title = String(data.get("title") || "").trim();
    if (!title) {
      setError("Le titre est requis.");
      return;
    }
    setError(null);

    const endsLocal = String(data.get("ends_at") || "");
    const coverInput = data.get("cover");
    const coverFile =
      coverInput instanceof File && coverInput.size > 0 ? coverInput : null;
    onSubmit(
      {
        title,
        description: String(data.get("description") || "") || null,
        offer_type: String(data.get("offer_type")),
        ends_at: endsLocal ? new Date(endsLocal).toISOString() : null,
        status: data.get("status") === "published" ? "published" : "draft",
        city_id: cities ? String(data.get("city_id")) : undefined,
        is_featured: withFeatured ? data.get("featured") === "on" : undefined,
        coverFile,
      },
      () => form.reset(),
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        handle(e.currentTarget);
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="of-title">Titre</Label>
        <Input
          id="of-title"
          name="title"
          placeholder="Titre de l'offre"
          defaultValue={initialValues?.title ?? ""}
          aria-invalid={Boolean(error)}
        />
        {error && <p className="text-xs text-destructive">{error}</p>}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="of-desc">Description</Label>
        <Textarea
          id="of-desc"
          name="description"
          placeholder="Description"
          defaultValue={initialValues?.description ?? ""}
        />
      </div>

      {withCover && (
        <div className="space-y-1.5">
          <Label htmlFor="of-cover">Image de couverture</Label>
          <div className="flex items-center gap-3">
            {initialCoverUrl && (
              <img
                src={initialCoverUrl}
                alt=""
                className="size-14 shrink-0 rounded-md object-cover"
              />
            )}
            <Input
              id="of-cover"
              type="file"
              name="cover"
              accept="image/*"
              className="w-auto"
            />
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-end gap-4">
        {cities && (
          <div className="flex flex-col gap-1.5">
            <Label>Ville</Label>
            <SelectField
              name="city_id"
              placeholder="Ville…"
              ariaLabel="Ville"
              options={cities.map((c) => ({ value: c.id, label: c.name }))}
            />
          </div>
        )}
        <div className="flex flex-col gap-1.5">
          <Label>Type</Label>
          <SelectField
            name="offer_type"
            ariaLabel="Type d'offre"
            defaultValue={initialValues?.offer_type ?? OFFER_TYPES[0]?.value}
            options={OFFER_TYPES.map((t) => ({ value: t.value, label: t.label }))}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="of-ends">Fin</Label>
          <Input
            id="of-ends"
            type="datetime-local"
            name="ends_at"
            className="w-auto"
            defaultValue={
              initialValues?.ends_at ? isoToLocalInput(initialValues.ends_at) : ""
            }
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Statut</Label>
          <SelectField
            name="status"
            ariaLabel="Statut"
            defaultValue={initialValues?.status ?? "draft"}
            options={[
              { value: "draft", label: "Brouillon" },
              { value: "published", label: "Publié" },
            ]}
          />
        </div>
        {withFeatured && (
          <label className="flex items-center gap-1.5 text-sm">
            <input
              type="checkbox"
              name="featured"
              defaultChecked={initialValues?.is_featured ?? false}
            />
            À la une
          </label>
        )}
      </div>

      <Button type="submit" disabled={submitting}>
        {submitLabel}
      </Button>
    </form>
  );
}
