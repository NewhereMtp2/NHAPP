import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectField } from "@/components/ui/select-field";
import { Switch } from "@/components/ui/switch";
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
  price_cents: number | null; // facial price shown to non-members; null = not priced
  clear_price_cents: boolean; // edit: explicitly drop an existing facial price
  discount_pct: number | null; // % member discount (local_promotion)
  gift_text: string | null; // free gift, if any
  affiliate_url: string | null; // staff-only, affiliate_link offers
  ends_at: string | null; // ISO; null = no end date
  clear_ends_at: boolean; // edit: explicitly drop an existing end date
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
  withStaffTypes = false,
  initialCoverUrl,
  submitting,
  submitLabel = "Créer",
  initialValues,
  onSubmit,
}: {
  cities?: AdminCity[]; // provided → render a city selector
  withFeatured?: boolean; // staff-only "à la une" toggle (ADR-048)
  withCover?: boolean; // render a cover-image picker (uploaded by the parent after save)
  // Offer the NewHere-only types (affiliate link) and their fields. Staff surfaces only; the
  // server refuses them for a partner regardless of what the form sends.
  withStaffTypes?: boolean;
  initialCoverUrl?: string | null; // current cover preview (edit)
  submitting: boolean;
  submitLabel?: string;
  initialValues?: Partial<OfferFormValues>;
  onSubmit: (values: OfferFormValues, reset: () => void) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  // "Pas de date de fin": when on, ends_at is sent as null (open-ended offer, user.md).
  const [noEndDate, setNoEndDate] = useState(
    initialValues ? initialValues.ends_at == null : false,
  );
  // The affiliate URL only makes sense on an affiliate_link offer → follow the type live.
  const [offerType, setOfferType] = useState(
    initialValues?.offer_type ?? OFFER_TYPES[0]?.value,
  );
  const types = withStaffTypes
    ? OFFER_TYPES
    : OFFER_TYPES.filter((t) => !t.staffOnly);
  const isAffiliate = withStaffTypes && offerType === "affiliate_link";

  function handle(form: HTMLFormElement) {
    const data = new FormData(form);
    const title = String(data.get("title") || "").trim();
    if (!title) {
      setError("Le titre est requis.");
      return;
    }
    setError(null);

    const endsLocal = String(data.get("ends_at") || "");
    const discountRaw = String(data.get("discount_pct") || "").trim();
    const priceRaw = String(data.get("price") || "").trim();
    const affiliateRaw = String(data.get("affiliate_url") || "").trim();
    if (isAffiliate && !affiliateRaw) {
      setError("Renseigne le lien affilié.");
      return;
    }
    const coverInput = data.get("cover");
    const coverFile =
      coverInput instanceof File && coverInput.size > 0 ? coverInput : null;
    onSubmit(
      {
        title,
        description: String(data.get("description") || "") || null,
        offer_type: String(data.get("offer_type")),
        price_cents: priceRaw ? Math.round(Number(priceRaw) * 100) : null,
        clear_price_cents: !priceRaw,
        discount_pct: discountRaw ? Number(discountRaw) : null,
        gift_text: String(data.get("gift_text") || "") || null,
        affiliate_url: isAffiliate ? affiliateRaw : null,
        ends_at: noEndDate || !endsLocal ? null : new Date(endsLocal).toISOString(),
        clear_ends_at: noEndDate,
        status: data.get("status") === "published" ? "published" : "draft",
        city_id: cities ? String(data.get("city_id")) : undefined,
        is_featured: withFeatured ? data.get("featured") === "on" : undefined,
        coverFile,
      },
      () => {
        form.reset();
        setNoEndDate(false);
      },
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
          placeholder="Titre du Service & Produit"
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
        <div className="flex flex-col gap-1.5">
          {/* Facial price: what a non-member pays. The public embed shows it struck through
              against the member price, so an outside visitor sees what membership is worth. */}
          <Label htmlFor="of-price">Prix public (€)</Label>
          <Input
            id="of-price"
            type="number"
            name="price"
            min="0"
            step="0.01"
            placeholder="ex. 30"
            className="w-28"
            defaultValue={
              initialValues?.price_cents != null
                ? (initialValues.price_cents / 100).toString()
                : ""
            }
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="of-discount">Réduction abonné·es (%)</Label>
          <Input
            id="of-discount"
            type="number"
            name="discount_pct"
            min="0"
            max="100"
            placeholder="ex. 20"
            className="w-28"
            defaultValue={initialValues?.discount_pct ?? ""}
          />
        </div>
        <div className="flex flex-1 flex-col gap-1.5">
          <Label htmlFor="of-gift">Cadeau offert</Label>
          <Input
            id="of-gift"
            name="gift_text"
            placeholder="ex. un café offert"
            defaultValue={initialValues?.gift_text ?? ""}
          />
        </div>
      </div>

      {isAffiliate && (
        <div className="space-y-1.5">
          <Label htmlFor="of-affiliate">Lien affilié</Label>
          <Input
            id="of-affiliate"
            type="url"
            name="affiliate_url"
            placeholder="https://partenaire.example/offre?ref=newhere"
            defaultValue={initialValues?.affiliate_url ?? ""}
          />
          <p className="text-xs text-muted-foreground">
            Fourni par le partenaire, saisi par NewHere. Cliquable pour les membres.
          </p>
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
            ariaLabel="Type"
            defaultValue={initialValues?.offer_type ?? OFFER_TYPES[0]?.value}
            options={types.map((t) => ({ value: t.value, label: t.label }))}
            onValueChange={setOfferType}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="of-ends">Fin</Label>
          <Input
            id="of-ends"
            type="datetime-local"
            name="ends_at"
            className="w-auto"
            disabled={noEndDate}
            defaultValue={
              initialValues?.ends_at ? isoToLocalInput(initialValues.ends_at) : ""
            }
          />
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Switch
              checked={noEndDate}
              onCheckedChange={(v) => setNoEndDate(v === true)}
              aria-label="Pas de date de fin"
            />
            Pas de date de fin
          </label>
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
            <Switch
              name="featured"
              defaultChecked={initialValues?.is_featured ?? false}
              aria-label="À la une"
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
