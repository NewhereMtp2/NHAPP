import { useRef, useState } from "react";

import { AddressAutocomplete } from "@/components/ui/address-autocomplete";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { SelectField } from "@/components/ui/select-field";
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "@/i18n";
import type { AdminCity, Category } from "@/lib/queries";
import { useCategoryLabel } from "@/lib/use-category-label";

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
  tags: string[]; // free keywords beyond the categories (ADR-101)
  start_at?: string; // ISO — single-date mode (with optional recurrence)
  end_at?: string; // ISO — optional end of the single date; recurrence reuses its duration
  // create: arbitrary dates (custom-dates mode); edit: kept (with id) + new (id-less) dates (ADR-031).
  occurrences?: { id?: string; start_at: string; end_at?: string }[];
  is_free: boolean;
  price_cents: number | null;
  member_discount_pct: number | null; // subscriber discount % on a paid event (backoffice.md)
  // Early-bird price and the day it stops applying (ADR-085). Both or neither; `clear_presale`
  // is how an edit drops one, since an omitted field means "unchanged" server-side.
  presale_price_cents: number | null;
  presale_until: string | null; // ISO
  clear_presale?: boolean;
  currency: string | null;
  capacity: number | null;
  status: string;
  recurrence_type: string;
  city_id?: string; // set only when a city selector is shown
  is_featured?: boolean; // set only when the featured toggle is shown (staff)
  // Every picked image, in order; the first becomes the cover. Uploaded by the parent once
  // the entity exists — a partner used to have to save, reopen and edit to add a second one
  // (client feedback 2026-08-17, ADR-085).
  imageFiles?: File[];
}

type FieldErrors = Partial<
  Record<"title" | "categories" | "dates" | "price", string>
>;

/** ISO → the `yyyy-mm-dd` a `type="date"` input wants, in the *local* day (not UTC's). */
function toDateInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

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
  moderated = false,
  initialCoverUrl,
  submitting,
  submitLabel,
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
  // This actor's content goes through NewHere review (ADR-072/084): no status dropdown offering
  // "Publié" the server would clamp anyway — "save draft" / "send for review" instead.
  moderated?: boolean;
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
  const { t } = useTranslation();
  const categoryLabel = useCategoryLabel();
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
    if (!title) next.title = t("event.form.err.title");

    const slugs = data.getAll("cat").map(String);
    if (slugs.length === 0) next.categories = t("event.form.err.categories");

    // Block past dates at creation / when adding a date: a past-only occurrence is hidden from
    // discovery & buying (detail returns upcoming only), which is the "no date available" footgun.
    const isPast = (v: string) => new Date(v).getTime() < Date.now();

    // An end is always optional, but when given it must come after its start.
    const endsBeforeStart = (r: DateRow) =>
      Boolean(r.end) &&
      new Date(r.end).getTime() <= new Date(r.start).getTime();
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
    let occurrences:
      | { id?: string; start_at: string; end_at?: string }[]
      | undefined;
    if (isEdit) {
      const addedRaw = filled(newDates);
      if (addedRaw.some((r) => isPast(r.start)))
        next.dates = t("event.form.err.addedFutureDates");
      else if (addedRaw.some(endsBeforeStart))
        next.dates = t("event.form.err.endBeforeStart");
      const desired = [
        ...keptOcc.map((o) => ({ id: o.id, start_at: o.start_at })),
        ...addedRaw.map(toOccurrence),
      ];
      if (desired.length === 0) next.dates = t("event.form.err.keepOneDate");
      else if (!next.dates) occurrences = desired;
    } else if (customDates) {
      const picked = filled(dates);
      if (picked.length === 0) next.dates = t("event.form.err.addOneDate");
      else if (picked.some((r) => isPast(r.start)))
        next.dates = t("event.form.err.futureDates");
      else if (picked.some(endsBeforeStart))
        next.dates = t("event.form.err.endBeforeStart");
      else occurrences = picked.map(toOccurrence);
    } else {
      const raw = String(data.get("start_at") || "");
      const rawEnd = String(data.get("end_at") || "");
      if (!raw) next.dates = t("event.form.err.dateRequired");
      else if (isPast(raw)) next.dates = t("event.form.err.dateFuture");
      else if (endsBeforeStart({ start: raw, end: rawEnd }))
        next.dates = t("event.form.err.endBeforeStart");
      else {
        start_at = new Date(raw).toISOString();
        end_at = rawEnd ? new Date(rawEnd).toISOString() : undefined;
      }
    }

    const free = data.get("is_free") === "on";
    const priceRaw = Number(data.get("price") || 0);
    if (!free && (!Number.isFinite(priceRaw) || priceRaw <= 0))
      next.price = t("event.form.err.price");
    const discountRaw = String(data.get("member_discount_pct") || "").trim();
    const presaleRaw = Number(data.get("presale_price") || 0);
    const presaleUntilRaw = String(data.get("presale_until") || "").trim();
    const hasPresale = !free && presaleRaw > 0 && Boolean(presaleUntilRaw);
    if (!free && presaleRaw > 0 !== Boolean(presaleUntilRaw))
      next.price = t("event.form.err.presalePair");
    else if (hasPresale && presaleRaw >= priceRaw)
      next.price = t("event.form.err.presaleCheaper");

    if (Object.keys(next).length > 0) {
      setErrors(next);
      return;
    }
    setErrors({});

    const imageFiles = data
      .getAll("cover")
      .filter((f): f is File => f instanceof File && f.size > 0);

    onSubmit(
      {
        title,
        description: String(data.get("description") || "") || null,
        venue_name: String(data.get("venue_name") || "") || null,
        address: String(data.get("address") || "") || null,
        category_slugs: slugs,
        primary_category_slug: slugs[0],
        tags: String(data.get("tags") || "")
          .split(",")
          .map((k) => k.trim())
          .filter(Boolean),
        start_at,
        end_at,
        occurrences,
        is_free: free,
        price_cents: free ? null : Math.round(priceRaw * 100),
        member_discount_pct: free || !discountRaw ? null : Number(discountRaw),
        presale_price_cents: hasPresale ? Math.round(presaleRaw * 100) : null,
        // End of the chosen day, so "prévente jusqu'au 3" includes the 3rd.
        presale_until: hasPresale
          ? new Date(`${presaleUntilRaw}T23:59:59`).toISOString()
          : null,
        clear_presale: !hasPresale,
        currency: free ? null : "eur",
        capacity: data.get("capacity") ? Number(data.get("capacity")) : null,
        // "Publier" overrides the status select; "Enregistrer" respects it. A partner is clamped
        // back to pending_review server-side either way (ADR-072).
        // On a moderated surface there is no status select, so "save" means draft; the server
        // clamps a partner's "publish" to pending_review anyway (ADR-072/084).
        status:
          intent.current === "publish"
            ? "published"
            : moderated
              ? "draft"
              : String(data.get("status") ?? "draft"),
        recurrence_type:
          !isEdit && !customDates && withRecurrence
            ? String(data.get("recurrence_type"))
            : "none",
        city_id: cities ? String(data.get("city_id")) : undefined,
        is_featured: withFeatured ? data.get("featured") === "on" : undefined,
        imageFiles,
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
          placeholder={t("event.form.titlePlaceholder")}
          defaultValue={initialValues?.title ?? ""}
          aria-invalid={Boolean(errors.title)}
        />
      </Field>

      <Field label="Description" htmlFor="ev-desc">
        <Textarea
          id="ev-desc"
          name="description"
          placeholder={t("field.description")}
          defaultValue={initialValues?.description ?? ""}
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Lieu" htmlFor="ev-venue">
          <Input
            id="ev-venue"
            name="venue_name"
            placeholder={t("event.form.venue")}
            defaultValue={initialValues?.venue_name ?? ""}
          />
        </Field>
        <Field label="Adresse" htmlFor="ev-address">
          <AddressAutocomplete
            id="ev-address"
            name="address"
            placeholder={t("event.form.address")}
            defaultValue={initialValues?.address ?? ""}
          />
        </Field>
      </div>

      {withCover && (
        <Field label={t("event.form.cover")}>
          <div className="flex items-center gap-3">
            {initialCoverUrl && (
              <img
                src={initialCoverUrl}
                alt=""
                className="size-14 shrink-0 rounded-md object-cover"
              />
            )}
            <Input
              type="file"
              name="cover"
              accept="image/*"
              multiple
              className="w-auto"
            />
          </div>
        </Field>
      )}

      <Field label={t("event.form.categories")} error={errors.categories}>
        <div className="flex flex-wrap gap-2 text-sm">
          {categories.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {t("event.form.noCategories")}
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
              {categoryLabel(c.slug)}
            </Label>
          ))}
        </div>
      </Field>

      <Field label={t("event.form.tags")} htmlFor="ev-tags">
        <Input
          id="ev-tags"
          name="tags"
          defaultValue={initialValues?.tags?.join(", ")}
          placeholder={t("event.form.tagsPlaceholder")}
        />
        <p className="text-xs text-muted-foreground">
          {t("event.form.tagsHint")}
        </p>
      </Field>

      <div className="flex flex-wrap items-end gap-4">
        {cities && (
          <Field label={t("event.form.city")}>
            <SelectField
              name="city_id"
              placeholder={t("event.form.city")}
              ariaLabel={t("event.form.city")}
              options={cities.map((c) => ({ value: c.id, label: c.name }))}
            />
          </Field>
        )}
        {!isEdit && (
          <Field label={t("event.form.capacity")}>
            <Input
              type="number"
              name="capacity"
              min="1"
              placeholder="∞"
              className="w-24"
            />
          </Field>
        )}
        {!moderated && (
          <Field label={t("field.status")}>
            <SelectField
              name="status"
              ariaLabel={t("field.status")}
              defaultValue={initialValues?.status ?? "draft"}
              options={[
                { value: "draft", label: t("contentStatus.draft") },
                { value: "published", label: t("contentStatus.published") },
              ]}
            />
          </Field>
        )}
      </div>

      {!isEdit && (
        <Field
          label={t("event.form.dates")}
          error={errors.dates}
          hint={
            <label className="flex items-center gap-1.5 font-normal text-muted-foreground">
              <Switch
                checked={customDates}
                onCheckedChange={(v) => setCustomDates(v === true)}
                aria-label={t("event.form.customDates")}
              />
              {t("event.form.customDates")}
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
                <span className="text-xs text-muted-foreground">
                  {t("event.form.start")}
                </span>
                <Input
                  type="datetime-local"
                  name="start_at"
                  className="w-auto"
                  aria-label={t("event.form.start")}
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
                  aria-label={t("event.form.end")}
                />
              </div>
              {withRecurrence && (
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground">
                    {t("event.form.recurrence")}
                  </span>
                  <SelectField
                    name="recurrence_type"
                    ariaLabel={t("event.form.recurrence")}
                    defaultValue="none"
                    options={[
                      { value: "none", label: t("event.form.recurrence.none") },
                      {
                        value: "weekly",
                        label: t("event.form.recurrence.weekly"),
                      },
                      {
                        value: "monthly",
                        label: t("event.form.recurrence.monthly"),
                      },
                    ]}
                  />
                </div>
              )}
            </div>
          )}
        </Field>
      )}

      {isEdit && (
        <Field label={t("event.form.occurrences")} error={errors.dates}>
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
                    aria-label={t("event.form.removeDate")}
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
            aria-label={t("event.form.free")}
          />
          {t("event.form.free")}
        </label>
        {!isFree && (
          <Field label={t("event.form.price")} error={errors.price}>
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
          <Field label={t("event.form.presalePrice")}>
            <Input
              type="number"
              name="presale_price"
              min="0"
              step="0.01"
              placeholder={t("state.optional")}
              defaultValue={
                initialValues?.presale_price_cents != null
                  ? (initialValues.presale_price_cents / 100).toString()
                  : ""
              }
              className="w-28"
            />
          </Field>
        )}
        {!isFree && (
          <Field label={t("event.form.presaleUntil")}>
            <Input
              type="date"
              name="presale_until"
              defaultValue={toDateInput(initialValues?.presale_until)}
              className="w-40"
            />
          </Field>
        )}
        {!isFree && (
          <Field label={t("event.form.memberDiscount")}>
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
              aria-label={t("event.form.featured")}
            />
            À la une
          </label>
        )}
      </div>

      {moderated && (
        <p className="text-xs text-muted-foreground">
          {t("form.reviewNotice")}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="submit"
          variant={moderated ? "outline" : "default"}
          disabled={submitting}
          onClick={() => (intent.current = "save")}
        >
          {submitLabel ??
            (moderated ? t("form.saveDraft") : t("action.create"))}
        </Button>
        {(withPublish || moderated) && (
          <Button
            type="submit"
            variant={moderated ? "default" : "outline"}
            disabled={submitting}
            onClick={() => (intent.current = "publish")}
          >
            {moderated ? t("form.submitForReview") : t("action.publish")}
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
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">
          {t("event.form.start")}
        </span>
        <Input
          type="datetime-local"
          value={row.start}
          onChange={(e) => onChange({ ...row, start: e.target.value })}
          className="w-auto"
          aria-label={t("event.form.start")}
        />
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">
          {t("event.form.end")} ({t("state.optional")})
        </span>
        <Input
          type="datetime-local"
          value={row.end}
          onChange={(e) => onChange({ ...row, end: e.target.value })}
          className="w-auto"
          aria-label={t("event.form.end")}
        />
      </div>
      {onRemove && (
        <button
          type="button"
          aria-label={t("event.form.removeDate")}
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
