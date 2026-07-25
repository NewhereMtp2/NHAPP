import { useRef, useState } from "react";

import { AddressAutocomplete } from "@/components/ui/address-autocomplete";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { SelectField } from "@/components/ui/select-field";
import { Textarea } from "@/components/ui/textarea";
import type { AdminCity, Category } from "@/lib/queries";

// Uncontrolled, presentational event form (create + edit). Owns its fields, parses FormData and
// calls onSubmit(values, reset); the parent owns the mutation + invalidation. Two date modes
// (ADR-031): a single date with optional weekly/monthly recurrence, or "custom dates". In `edit`
// mode it shows only the definition fields the PATCH accepts (title/description/categories/price/
// status/featured) — dates/recurrence/capacity are not editable via PATCH (ADR-031). shadcn inputs
// keep the uncontrolled FormData contract; the Select mirrors its value into a hidden input.
export interface EventFormValues {
  title: string;
  description: string | null;
  venue_name: string | null;
  address: string | null;
  category_slugs: string[];
  primary_category_slug: string;
  start_at?: string; // ISO — single-date mode (with optional recurrence)
  end_at?: string; // ISO — optional end of the single date; recurrence reuses its duration
  // create: arbitrary dates (custom-dates mode); edit: kept (with id) + new (id-less) dates (ADR-031).
  occurrences?: { id?: string; start_at: string; end_at?: string }[];
  is_free: boolean;
  price_cents: number | null;
  member_discount_pct: number | null; // subscriber discount % on a paid event (backoffice.md)
  currency: string | null;
  capacity: number | null;
  status: string;
  recurrence_type: string;
  city_id?: string; // set only when a city selector is shown
  is_featured?: boolean; // set only when the featured toggle is shown (staff)
  coverFile?: File | null; // selected cover image (uploaded by the parent after create/update)
}

type FieldErrors = Partial<Record<"title" | "categories" | "dates" | "price", string>>;

/** One date row: a start and an optional end, both `datetime-local` strings. */
type DateRow = { start: string; end: string };

const blankRow = (): DateRow => ({ start: "", end: "" });

export function EventForm({
  categories,
  cities,
  withRecurrence = false,
  withFeatured = false,
  withCover = false,
  withPublish = false,
  initialCoverUrl,
  submitting,
  submitLabel = "Créer",
  mode = "create",
  initialValues,
  initialOccurrences,
  onSubmit,
}: {
  categories: Category[];
  cities?: AdminCity[]; // provided → render a city selector
  withRecurrence?: boolean;
  withFeatured?: boolean; // staff-only "à la une" toggle (ADR-048)
  withCover?: boolean; // render a cover-image picker (uploaded by the parent after save)
  // Render a second submit that forces `published`, next to the status-respecting "Enregistrer"
  // (backoffice.md). Staff surfaces only — a partner cannot self-publish (ADR-072).
  withPublish?: boolean;
  initialCoverUrl?: string | null; // current cover preview (edit)
  submitting: boolean;
  submitLabel?: string;
  mode?: "create" | "edit"; // edit → definition fields + occurrence add/remove (no recurrence/capacity)
  initialValues?: Partial<EventFormValues>;
  // Existing occurrences for edit mode (add/remove dates; removal blocked when participants > 0).
  initialOccurrences?: {
    id: string;
    start_at: string;
    end_at?: string | null;
    participant_count: number;
  }[];
  onSubmit: (values: EventFormValues, reset: () => void) => void;
}) {
  const isEdit = mode === "edit";
  const [errors, setErrors] = useState<FieldErrors>({});
  const [customDates, setCustomDates] = useState(false);
  const [dates, setDates] = useState<DateRow[]>([blankRow()]);
  const [isFree, setIsFree] = useState(initialValues?.is_free ?? true);
  // Edit-mode occurrence editing (ADR-031): keep existing (by id) + add new dates.
  const [keptOcc, setKeptOcc] = useState(() => initialOccurrences ?? []);
  const [newDates, setNewDates] = useState<DateRow[]>([]);
  // Which button was pressed: "Enregistrer" keeps the chosen status, "Publier" forces published
  // (backoffice.md). Uncontrolled form → a ref, read in handle() before building the values.
  const intent = useRef<"save" | "publish">("save");

  function handle(form: HTMLFormElement) {
    const data = new FormData(form);
    const next: FieldErrors = {};

    const title = String(data.get("title") || "").trim();
    if (!title) next.title = "Le titre est requis.";

    const slugs = data.getAll("cat").map(String);
    if (slugs.length === 0) next.categories = "Sélectionne au moins une catégorie.";

    // Block past dates at creation / when adding a date: a past-only occurrence is hidden from
    // discovery & buying (detail returns upcoming only), which is the "no date available" footgun.
    const isPast = (v: string) => new Date(v).getTime() < Date.now();

    // An end is always optional, but when given it must come after its start.
    const endsBeforeStart = (r: DateRow) =>
      Boolean(r.end) && new Date(r.end).getTime() <= new Date(r.start).getTime();
    const filled = (rows: DateRow[]) =>
      rows
        .map((r) => ({ start: r.start.trim(), end: r.end.trim() }))
        .filter((r) => r.start);
    const toOccurrence = (r: DateRow) => ({
      start_at: new Date(r.start).toISOString(),
      end_at: r.end ? new Date(r.end).toISOString() : undefined,
    });

    let start_at: string | undefined;
    let end_at: string | undefined;
    let occurrences: { id?: string; start_at: string; end_at?: string }[] | undefined;
    if (isEdit) {
      const addedRaw = filled(newDates);
      if (addedRaw.some((r) => isPast(r.start)))
        next.dates = "Les dates ajoutées doivent être dans le futur.";
      else if (addedRaw.some(endsBeforeStart))
        next.dates = "L'heure de fin doit suivre l'heure de début.";
      const desired = [
        ...keptOcc.map((o) => ({ id: o.id, start_at: o.start_at })),
        ...addedRaw.map(toOccurrence),
      ];
      if (desired.length === 0) next.dates = "Garde au moins une date.";
      else if (!next.dates) occurrences = desired;
    } else if (customDates) {
      const picked = filled(dates);
      if (picked.length === 0) next.dates = "Ajoute au moins une date.";
      else if (picked.some((r) => isPast(r.start)))
        next.dates = "Les dates doivent être dans le futur.";
      else if (picked.some(endsBeforeStart))
        next.dates = "L'heure de fin doit suivre l'heure de début.";
      else occurrences = picked.map(toOccurrence);
    } else {
      const raw = String(data.get("start_at") || "");
      const rawEnd = String(data.get("end_at") || "");
      if (!raw) next.dates = "La date est requise.";
      else if (isPast(raw)) next.dates = "La date doit être dans le futur.";
      else if (endsBeforeStart({ start: raw, end: rawEnd }))
        next.dates = "L'heure de fin doit suivre l'heure de début.";
      else {
        start_at = new Date(raw).toISOString();
        end_at = rawEnd ? new Date(rawEnd).toISOString() : undefined;
      }
    }

    const free = data.get("is_free") === "on";
    const priceRaw = Number(data.get("price") || 0);
    if (!free && (!Number.isFinite(priceRaw) || priceRaw <= 0))
      next.price = "Indique un prix supérieur à 0 €.";
    const discountRaw = String(data.get("member_discount_pct") || "").trim();

    if (Object.keys(next).length > 0) {
      setErrors(next);
      return;
    }
    setErrors({});

    const coverInput = data.get("cover");
    const coverFile =
      coverInput instanceof File && coverInput.size > 0 ? coverInput : null;

    onSubmit(
      {
        title,
        description: String(data.get("description") || "") || null,
        venue_name: String(data.get("venue_name") || "") || null,
        address: String(data.get("address") || "") || null,
        category_slugs: slugs,
        primary_category_slug: slugs[0],
        start_at,
        end_at,
        occurrences,
        is_free: free,
        price_cents: free ? null : Math.round(priceRaw * 100),
        member_discount_pct: free || !discountRaw ? null : Number(discountRaw),
        currency: free ? null : "eur",
        capacity: data.get("capacity") ? Number(data.get("capacity")) : null,
        // "Publier" overrides the status select; "Enregistrer" respects it. A partner is clamped
        // back to pending_review server-side either way (ADR-072).
        status: intent.current === "publish" ? "published" : String(data.get("status")),
        recurrence_type:
          !isEdit && !customDates && withRecurrence
            ? String(data.get("recurrence_type"))
            : "none",
        city_id: cities ? String(data.get("city_id")) : undefined,
        is_featured: withFeatured ? data.get("featured") === "on" : undefined,
        coverFile,
      },
      () => {
        form.reset();
        setDates([blankRow()]);
        setCustomDates(false);
        setIsFree(true);
        setNewDates([]);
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
      <Field label="Titre" error={errors.title} htmlFor="ev-title">
        <Input
          id="ev-title"
          name="title"
          placeholder="Titre de l'événement"
          defaultValue={initialValues?.title ?? ""}
          aria-invalid={Boolean(errors.title)}
        />
      </Field>

      <Field label="Description" htmlFor="ev-desc">
        <Textarea
          id="ev-desc"
          name="description"
          placeholder="Description"
          defaultValue={initialValues?.description ?? ""}
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Lieu" htmlFor="ev-venue">
          <Input
            id="ev-venue"
            name="venue_name"
            placeholder="Nom du lieu (ex. Café Riche)"
            defaultValue={initialValues?.venue_name ?? ""}
          />
        </Field>
        <Field label="Adresse" htmlFor="ev-address">
          <AddressAutocomplete
            id="ev-address"
            name="address"
            placeholder="Adresse complète (ex. 2 Place de la Comédie, Montpellier)"
            defaultValue={initialValues?.address ?? ""}
          />
        </Field>
      </div>

      {withCover && (
        <Field label="Image de couverture">
          <div className="flex items-center gap-3">
            {initialCoverUrl && (
              <img
                src={initialCoverUrl}
                alt=""
                className="size-14 shrink-0 rounded-md object-cover"
              />
            )}
            <Input type="file" name="cover" accept="image/*" className="w-auto" />
          </div>
        </Field>
      )}

      <Field label="Catégories" error={errors.categories}>
        <div className="flex flex-wrap gap-2 text-sm">
          {categories.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Aucune catégorie disponible (lancer le seed ?).
            </p>
          )}
          {categories.map((c) => (
            <Label
              key={c.slug}
              htmlFor={`cat-${c.slug}`}
              className="flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 font-normal"
            >
              <Checkbox
                id={`cat-${c.slug}`}
                name="cat"
                value={c.slug}
                defaultChecked={initialValues?.category_slugs?.includes(c.slug)}
              />
              {c.label}
            </Label>
          ))}
        </div>
      </Field>

      <div className="flex flex-wrap items-end gap-4">
        {cities && (
          <Field label="Ville">
            <SelectField
              name="city_id"
              placeholder="Ville…"
              ariaLabel="Ville"
              options={cities.map((c) => ({ value: c.id, label: c.name }))}
            />
          </Field>
        )}
        {!isEdit && (
          <Field label="Capacité">
            <Input
              type="number"
              name="capacity"
              min="1"
              placeholder="∞"
              className="w-24"
            />
          </Field>
        )}
        <Field label="Statut">
          <SelectField
            name="status"
            ariaLabel="Statut"
            defaultValue={initialValues?.status ?? "draft"}
            options={[
              { value: "draft", label: "Brouillon" },
              { value: "published", label: "Publié" },
            ]}
          />
        </Field>
      </div>

      {!isEdit && (
        <Field
          label="Dates"
          error={errors.dates}
          hint={
            <label className="flex items-center gap-1.5 font-normal text-muted-foreground">
              <Switch
                checked={customDates}
                onCheckedChange={(v) => setCustomDates(v === true)}
                aria-label="Dates personnalisées"
              />
              Dates personnalisées
            </label>
          }
        >
          {customDates ? (
            <div className="space-y-2 text-sm">
              {dates.map((d, i) => (
                <DateRowFields
                  key={i}
                  row={d}
                  onChange={(row) =>
                    setDates((prev) => prev.map((x, j) => (j === i ? row : x)))
                  }
                  onRemove={
                    dates.length > 1
                      ? () => setDates((prev) => prev.filter((_, j) => j !== i))
                      : undefined
                  }
                />
              ))}
              <button
                type="button"
                onClick={() => setDates((prev) => [...prev, blankRow()])}
                className="text-brand-ink underline-offset-4 hover:underline"
              >
                + ajouter une date
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-end gap-4">
              <div className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Début</span>
                <Input
                  type="datetime-local"
                  name="start_at"
                  className="w-auto"
                  aria-label="Début"
                  aria-invalid={Boolean(errors.dates)}
                />
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">
                  Fin (facultatif)
                </span>
                <Input
                  type="datetime-local"
                  name="end_at"
                  className="w-auto"
                  aria-label="Heure de fin"
                />
              </div>
              {withRecurrence && (
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground">
                    Récurrence
                  </span>
                  <SelectField
                    name="recurrence_type"
                    ariaLabel="Récurrence"
                    defaultValue="none"
                    options={[
                      { value: "none", label: "Aucune" },
                      { value: "weekly", label: "Hebdo" },
                      { value: "monthly", label: "Mensuel" },
                    ]}
                  />
                </div>
              )}
            </div>
          )}
        </Field>
      )}

      {isEdit && (
        <Field label="Dates (occurrences)" error={errors.dates}>
          <div className="space-y-2 text-sm">
            {keptOcc.map((o) => (
              <div
                key={o.id}
                className="flex items-center justify-between gap-2 rounded-md border px-3 py-1.5"
              >
                <span>
                  {new Date(o.start_at).toLocaleString()}
                  {o.end_at && ` → ${new Date(o.end_at).toLocaleTimeString()}`}
                </span>
                {o.participant_count > 0 ? (
                  <span className="text-xs text-muted-foreground">
                    {o.participant_count} inscrit·e·s — annuler via le check-in
                  </span>
                ) : (
                  <button
                    type="button"
                    aria-label="Retirer cette date"
                    onClick={() =>
                      setKeptOcc((prev) => prev.filter((x) => x.id !== o.id))
                    }
                    className="text-muted-foreground hover:text-destructive"
                  >
                    ✕
                  </button>
                )}
              </div>
            ))}
            {newDates.map((d, i) => (
              <DateRowFields
                key={`new-${i}`}
                row={d}
                onChange={(row) =>
                  setNewDates((prev) => prev.map((x, j) => (j === i ? row : x)))
                }
                onRemove={() =>
                  setNewDates((prev) => prev.filter((_, j) => j !== i))
                }
              />
            ))}
            <button
              type="button"
              onClick={() => setNewDates((prev) => [...prev, blankRow()])}
              className="text-brand-ink underline-offset-4 hover:underline"
            >
              + ajouter une date
            </button>
          </div>
        </Field>
      )}

      <div className="flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-1.5">
          <Switch
            name="is_free"
            checked={isFree}
            onCheckedChange={(v) => setIsFree(v === true)}
            aria-label="Gratuit"
          />
          Gratuit
        </label>
        {!isFree && (
          <Field label="Prix (€)" error={errors.price}>
            <Input
              type="number"
              name="price"
              min="0"
              step="0.01"
              defaultValue={
                initialValues?.price_cents != null
                  ? (initialValues.price_cents / 100).toString()
                  : ""
              }
              className="w-28"
              aria-invalid={Boolean(errors.price)}
            />
          </Field>
        )}
        {!isFree && (
          <Field label="Réduction abonnés (%)">
            <Input
              type="number"
              name="member_discount_pct"
              min="0"
              max="100"
              placeholder="ex. 20"
              defaultValue={initialValues?.member_discount_pct ?? ""}
              className="w-28"
            />
          </Field>
        )}
        {withFeatured && (
          <label className="flex items-center gap-1.5">
            <Switch
              name="featured"
              defaultChecked={initialValues?.is_featured ?? false}
              aria-label="À la une"
            />
            À la une
          </label>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="submit"
          disabled={submitting}
          onClick={() => (intent.current = "save")}
        >
          {submitLabel}
        </Button>
        {withPublish && (
          <Button
            type="submit"
            variant="outline"
            disabled={submitting}
            onClick={() => (intent.current = "publish")}
          >
            Publier
          </Button>
        )}
      </div>
    </form>
  );
}

// One editable occurrence: start + optional end, side by side. Shared by the custom-dates mode
// (create) and the "add a date" rows (edit) so both gain the end time in one place.
function DateRowFields({
  row,
  onChange,
  onRemove,
}: {
  row: DateRow;
  onChange: (row: DateRow) => void;
  onRemove?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">Début</span>
        <Input
          type="datetime-local"
          value={row.start}
          onChange={(e) => onChange({ ...row, start: e.target.value })}
          className="w-auto"
          aria-label="Début"
        />
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">Fin (facultatif)</span>
        <Input
          type="datetime-local"
          value={row.end}
          onChange={(e) => onChange({ ...row, end: e.target.value })}
          className="w-auto"
          aria-label="Fin"
        />
      </div>
      {onRemove && (
        <button
          type="button"
          aria-label="Retirer cette date"
          onClick={onRemove}
          className="pb-2 text-muted-foreground hover:text-destructive"
        >
          ✕
        </button>
      )}
    </div>
  );
}

// Label + control + optional inline error/hint. Local to the form; no global Field primitive yet.
function Field({
  label,
  htmlFor,
  error,
  hint,
  children,
}: {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={htmlFor}>{label}</Label>
        {hint}
      </div>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
