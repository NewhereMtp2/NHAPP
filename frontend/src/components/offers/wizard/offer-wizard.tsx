import { Check, Loader2, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { type TranslationKey, useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import {
  type OfferDraftSubmitted,
  type WizardSettings,
  useCategories,
  useDescribeOffer,
  useDuplicateOfferDraft,
  useSaveOfferDraft,
  useSubmitOfferDraft,
  useTranslateOfferText,
  useUploadDraftPhoto,
} from "@/lib/queries";
import { useFormat } from "@/lib/use-format";
import { useCategoryLabel } from "@/lib/use-category-label";
import { cn } from "@/lib/utils";

import { WizardPreview } from "./wizard-preview";
import {
  KINDS,
  type Kind,
  SCOPE_KINDS,
  type Lang,
  STEPS,
  type WizardState,
  blockers,
  checklist,
  parsePrice,
  scopeOf,
  switchKind,
} from "./wizard-state";

// The offer wizard (ADR-102, client spec « création d'offre partenaire »): five short steps,
// only the fields the chosen kind needs, a live preview, server-side autosave. Shared by the
// partner and admin surfaces. A deliberate exception to the uncontrolled-form convention
// (ADR-062): the live preview and the autosave both need every keystroke.

const SAVE_DELAY_MS = 800;
const LANGS: Lang[] = ["fr", "en", "es"];

export function OfferWizard({
  draftId,
  initial,
  settings,
  moderated,
  onRestart,
  onOpenDraft,
}: {
  draftId: string;
  initial: WizardState;
  settings: WizardSettings;
  moderated: boolean; // partner → review; admin → published directly
  onRestart: () => void;
  onOpenDraft: (id: string) => void;
}) {
  const { t } = useTranslation();
  const [s, setS] = useState<WizardState>(initial);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [result, setResult] = useState<OfferDraftSubmitted | null>(null);
  const save = useSaveOfferDraft();
  const submit = useSubmitOfferDraft();
  const duplicate = useDuplicateOfferDraft();
  const first = useRef(true);

  // Autosave, debounced: the whole state, so the draft resumes anywhere (spec §6).
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (result) return;
    const timer = setTimeout(() => {
      save.mutate(
        { id: draftId, state: s },
        { onSuccess: () => setSavedAt(new Date()) },
      );
    }, SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [s, draftId, result]);

  const set = (patch: Partial<WizardState>) =>
    setS((prev) => ({ ...prev, ...patch }));
  const go = (step: number) => {
    if (step > 0 && !s.type) return;
    set({ step });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  function send() {
    // Flush the latest state first, then submit.
    save.mutate(
      { id: draftId, state: s },
      {
        onSuccess: () =>
          submit.mutate(draftId, {
            onSuccess: setResult,
            onError: (err) => toast.error(errorMessage(err)),
          }),
        onError: (err) => toast.error(errorMessage(err)),
      },
    );
  }

  const last = s.step === STEPS.length - 1;
  const blocking = blockers(s);

  return (
    <div className="space-y-6">
      <nav
        aria-label={t("wizard.title")}
        className="flex gap-1.5 overflow-x-auto pb-1"
      >
        {STEPS.map((label, i) => (
          <button
            key={label}
            type="button"
            disabled={(i > 0 && !s.type) || Boolean(result)}
            aria-current={i === s.step ? "step" : undefined}
            onClick={() => go(i)}
            className={cn(
              "flex min-h-11 flex-1 shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold transition-colors disabled:opacity-50",
              i === s.step
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-secondary-foreground hover:bg-accent",
            )}
          >
            <span
              className={cn(
                "grid size-6 place-items-center rounded-full text-xs",
                i < s.step
                  ? "bg-brand text-primary-foreground"
                  : "bg-background/30",
              )}
            >
              {i < s.step ? <Check className="size-3.5" /> : i + 1}
            </span>
            {t(label)}
          </button>
        ))}
      </nav>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Card className="space-y-5 p-5 shadow-sm sm:p-7" aria-live="polite">
          {result ? (
            <Sent
              result={result}
              moderated={moderated}
              busy={duplicate.isPending}
              onDuplicate={() =>
                duplicate.mutate(draftId, {
                  onSuccess: (d) => onOpenDraft(d.id),
                  onError: (err) => toast.error(errorMessage(err)),
                })
              }
              onAnother={onRestart}
            />
          ) : (
            <>
              {s.step === 0 && (
                <StepType
                  value={s.type}
                  kinds={kindsFor(s.type)}
                  onPick={(kind) =>
                    setS((prev) =>
                      prev.type === kind
                        ? prev
                        : { ...switchKind(prev, kind), step: prev.step },
                    )
                  }
                />
              )}
              {s.step === 1 && <StepEssentials s={s} set={set} />}
              {s.step === 2 && (
                <StepPrice s={s} set={set} settings={settings} />
              )}
              {s.step === 3 && <StepDetails s={s} set={set} />}
              {s.step === 4 && <StepPublish s={s} set={set} />}

              <div className="flex flex-wrap justify-between gap-3 pt-2">
                {s.step > 0 ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => go(s.step - 1)}
                  >
                    {t("wizard.back")}
                  </Button>
                ) : (
                  <span />
                )}
                {last ? (
                  <Button
                    type="button"
                    disabled={
                      !s.attested ||
                      blocking.length > 0 ||
                      submit.isPending ||
                      save.isPending
                    }
                    onClick={send}
                  >
                    {submit.isPending && (
                      <Loader2 className="size-4 animate-spin" />
                    )}
                    {moderated
                      ? t("wizard.pub.submit")
                      : t("wizard.pub.publish")}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    disabled={!s.type}
                    onClick={() => go(s.step + 1)}
                  >
                    {t("wizard.continue")}
                  </Button>
                )}
              </div>
              {last && blocking.length > 0 && (
                <p className="text-sm text-destructive">
                  {t("wizard.pub.missing", {
                    fields: blocking.map((k) => t(k)).join(", "),
                  })}
                </p>
              )}
              <SaveStatus pending={save.isPending} at={savedAt} />
            </>
          )}
        </Card>

        <WizardPreview s={s} settings={settings} />
      </div>
    </div>
  );
}

function SaveStatus({ pending, at }: { pending: boolean; at: Date | null }) {
  const { t } = useTranslation();
  const f = useFormat();
  if (pending)
    return (
      <p className="text-xs text-muted-foreground">{t("wizard.saving")}</p>
    );
  if (!at) return null;
  return (
    <p className="text-xs text-muted-foreground">
      {t("wizard.saved", { time: f.time(at) })}
    </p>
  );
}

// Once a draft has a kind, it stays within its group: an event can become a class and back,
// a service a product or a deal — never an event into a product (they are different entities).
function kindsFor(kind: Kind | ""): Kind[] | undefined {
  const scope = scopeOf(kind);
  return scope ? SCOPE_KINDS[scope] : undefined;
}

// ---- step 1 --------------------------------------------------------------------------------

export function StepType({
  value,
  onPick,
  kinds,
}: {
  value: Kind | "";
  onPick: (kind: Kind) => void;
  kinds?: Kind[]; // restrict to one entry point's kinds (events vs services)
}) {
  const { t } = useTranslation();
  return (
    <>
      <Heading title="wizard.type.heading" lead="wizard.type.lead" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {KINDS.filter((k) => !kinds || kinds.includes(k.id)).map((k) => {
          const Icon = k.icon;
          const on = value === k.id;
          return (
            <button
              key={k.id}
              type="button"
              aria-pressed={on}
              onClick={() => onPick(k.id)}
              className={cn(
                "min-h-11 rounded-xl border-2 p-4 text-left transition-colors",
                on
                  ? "border-primary bg-accent"
                  : "border-border bg-card hover:bg-secondary",
              )}
            >
              <Icon className="mb-2 size-8 text-primary" aria-hidden />
              <b className="block font-serif text-lg">{t(k.label)}</b>
              <small className="text-sm text-muted-foreground">
                {t(k.example)}
              </small>
            </button>
          );
        })}
      </div>
    </>
  );
}

// ---- step 2 --------------------------------------------------------------------------------

function StepEssentials({
  s,
  set,
}: {
  s: WizardState;
  set: (p: Partial<WizardState>) => void;
}) {
  const { t } = useTranslation();
  const describe = useDescribeOffer();
  const translateText = useTranslateOfferText();
  const upload = useUploadDraftPhoto();
  const kindIsEvent = s.type === "event" || s.type === "course";

  return (
    <>
      <Heading title="wizard.ess.heading" lead="wizard.ess.lead" />
      <Field id="wz-title" label={t("wizard.ess.title")}>
        <Input
          id="wz-title"
          maxLength={60}
          value={s.title}
          onChange={(e) => set({ title: e.target.value })}
        />
      </Field>
      <Field id="wz-photo" label={t("wizard.ess.photo")}>
        <div className="flex items-center gap-3">
          <Input
            id="wz-photo"
            type="file"
            accept="image/*"
            disabled={upload.isPending}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              upload.mutate(
                { file, entityType: kindIsEvent ? "event" : "offer" },
                {
                  onSuccess: (url) => set({ photo_url: url }),
                  onError: (err) => toast.error(errorMessage(err)),
                },
              );
            }}
          />
          {upload.isPending && <Loader2 className="size-4 animate-spin" />}
          {s.photo_url && (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={t("wizard.remove")}
              onClick={() => set({ photo_url: "" })}
            >
              <X className="size-4" />
            </Button>
          )}
        </div>
      </Field>
      <Field id="wz-kw" label={t("wizard.ess.help")}>
        <div className="flex flex-wrap gap-2">
          <Input
            id="wz-kw"
            className="flex-[1_1_200px]"
            value={s.keywords}
            placeholder={t("wizard.ess.helpPlaceholder")}
            onChange={(e) => set({ keywords: e.target.value })}
          />
          <Button
            type="button"
            variant="outline"
            disabled={!s.type || describe.isPending}
            onClick={() =>
              describe.mutate(
                {
                  kind: s.type,
                  keywords: s.keywords || s.title || "Montpellier",
                },
                {
                  onSuccess: (d) =>
                    set({ desc: { fr: d.fr, en: d.en, es: d.es } }),
                  onError: (err) => toast.error(errorMessage(err)),
                },
              )
            }
          >
            {describe.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Sparkles className="size-4" />
            )}
            {t("wizard.ess.suggest")}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          {t("wizard.ess.keywords")}
        </p>
      </Field>

      <div role="tablist" className="flex gap-1.5">
        {LANGS.map((l) => (
          <button
            key={l}
            type="button"
            role="tab"
            aria-selected={s.lang === l}
            onClick={() => set({ lang: l })}
            className={cn(
              "min-h-10 rounded-full border px-4 text-sm",
              s.lang === l
                ? "border-primary bg-primary text-primary-foreground"
                : "bg-card",
            )}
          >
            {t(`lang.${l}` as TranslationKey)}
          </button>
        ))}
      </div>
      <Field
        id="wz-desc"
        label={`${t("wizard.ess.description")}${s.lang === "fr" ? "" : ` ${t("wizard.ess.toReview")}`}`}
      >
        <Textarea
          id="wz-desc"
          rows={6}
          value={s.desc[s.lang]}
          onChange={(e) =>
            set({ desc: { ...s.desc, [s.lang]: e.target.value } })
          }
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">
            {s.lang === "fr"
              ? t("wizard.ess.noteFr")
              : t("wizard.ess.noteOther")}
          </p>
          {s.lang === "fr" && s.desc.fr.trim() && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={translateText.isPending}
              onClick={() =>
                translateText.mutate(s.desc.fr, {
                  onSuccess: (d) =>
                    set({ desc: { fr: s.desc.fr, en: d.en, es: d.es } }),
                  onError: (err) => toast.error(errorMessage(err)),
                })
              }
            >
              {translateText.isPending && (
                <Loader2 className="size-4 animate-spin" />
              )}
              {t("wizard.ess.translate")}
            </Button>
          )}
        </div>
      </Field>
    </>
  );
}

// ---- step 3 --------------------------------------------------------------------------------

const VAT_RATES: { value: string; label: TranslationKey | string }[] = [
  { value: "none", label: "wizard.vat.noneLong" },
  { value: "20", label: "20 %" },
  { value: "10", label: "10 %" },
  { value: "5.5", label: "5,5 %" },
  { value: "exonere", label: "wizard.vat.exonere" },
];

function StepPrice({
  s,
  set,
  settings,
}: {
  s: WizardState;
  set: (p: Partial<WizardState>) => void;
  settings: WizardSettings;
}) {
  const { t } = useTranslation();
  const f = useFormat();
  if (s.type === "deal")
    return (
      <>
        <Heading
          title="wizard.price.dealHeading"
          lead="wizard.price.dealLead"
        />
        <Field id="wz-disc" label={t("wizard.price.discount")}>
          <Input
            id="wz-disc"
            value={s.discount}
            placeholder={t("wizard.price.discountPlaceholder")}
            onChange={(e) => set({ discount: e.target.value })}
          />
        </Field>
      </>
    );

  const price = parsePrice(s.price);
  const rate = settings.commission_rate_pct;
  const ttc =
    Math.round(rate * (1 + settings.commission_vat_pct / 100) * 10) / 10;
  const commission = (price * ttc) / 100;
  const showCalc = s.payment === "app" && price > 0;
  const profileVat =
    settings.vat_regime === "franchise"
      ? t("wizard.vat.none")
      : settings.vat_regime === "exonere"
        ? t("wizard.vat.exonere")
        : t("wizard.vat.standard");
  const vatLabel = s.vat_override
    ? (() => {
        const r = VAT_RATES.find((v) => v.value === s.vat_rate);
        return r
          ? r.label.startsWith("wizard.")
            ? t(r.label as TranslationKey)
            : r.label
          : "";
      })()
    : profileVat;
  const isEvent = s.type === "event" || s.type === "course";

  return (
    <>
      <Heading title="wizard.price.heading" lead="wizard.price.lead" />
      <div className="grid gap-2.5" role="radiogroup">
        {(["free", "app", "onsite"] as const).map((p) => (
          <label
            key={p}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-xl border p-3",
              s.payment === p && "border-primary bg-accent",
            )}
          >
            <input
              type="radio"
              name="wz-pay"
              value={p}
              checked={s.payment === p}
              onChange={() => set({ payment: p })}
              className="mt-1 size-5 accent-primary"
            />
            <span>
              <b className="block">{t(`wizard.pay.${p}` as TranslationKey)}</b>
              <small className="text-sm text-muted-foreground">
                {t(`wizard.pay.${p}.hint` as TranslationKey)}
              </small>
            </span>
          </label>
        ))}
      </div>

      {s.payment !== "free" && (
        <>
          <div className="grid gap-x-4 sm:grid-cols-2">
            <Field
              id="wz-price"
              label={t(
                s.type === "product"
                  ? "wizard.price.amountPerItem"
                  : "wizard.price.amount",
              )}
            >
              <Input
                id="wz-price"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.5"
                value={s.price}
                onChange={(e) => set({ price: e.target.value })}
              />
            </Field>
            {(s.type === "service" || s.type === "product") && (
              <Field id="wz-price-max" label={t("wizard.price.rangeMax")}>
                <Input
                  id="wz-price-max"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.5"
                  value={s.price_max}
                  onChange={(e) => set({ price_max: e.target.value })}
                />
              </Field>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-secondary px-3 py-2 text-sm">
            <span>
              {t("wizard.vat.line", { rate: vatLabel })}{" "}
              {s.vat_override
                ? t("wizard.vat.forOffer")
                : t("wizard.vat.fromProfile")}
            </span>
            <Button
              type="button"
              variant="link"
              className="h-auto p-0"
              onClick={() =>
                set({ vat_override: !s.vat_override, vat_rate: "none" })
              }
            >
              {s.vat_override
                ? t("wizard.vat.reset")
                : t("wizard.vat.override")}
            </Button>
          </div>
          {s.vat_override && (
            <Field id="wz-vat" label={t("wizard.vat.select")}>
              <ControlledSelect
                id="wz-vat"
                value={s.vat_rate}
                onChange={(v) => set({ vat_rate: v })}
                options={VAT_RATES.map((r) => ({
                  value: r.value,
                  label: r.label.startsWith("wizard.")
                    ? t(r.label as TranslationKey)
                    : r.label,
                }))}
              />
              <p className="text-xs text-muted-foreground">
                {t("wizard.vat.responsible")}
              </p>
            </Field>
          )}

          {showCalc && (
            <dl className="space-y-1 border-t border-dashed pt-3 text-sm">
              <Row
                label={t("wizard.calc.client")}
                value={f.price(Math.round(price * 100))}
              />
              <Row
                label={t("wizard.calc.commission", {
                  rate: f.number(rate),
                  ttc: f.number(ttc),
                })}
                value={`− ${f.price(Math.round(commission * 100))}`}
              />
              <Row
                strong
                label={t("wizard.calc.you")}
                value={f.price(Math.round((price - commission) * 100))}
              />
            </dl>
          )}

          {isEvent && s.payment === "app" && <Tariffs s={s} set={set} />}
        </>
      )}
    </>
  );
}

function Tariffs({
  s,
  set,
}: {
  s: WizardState;
  set: (p: Partial<WizardState>) => void;
}) {
  const { t } = useTranslation();
  const update = (i: number, patch: Partial<WizardState["tariffs"][number]>) =>
    set({
      tariffs: s.tariffs.map((x, j) => (j === i ? { ...x, ...patch } : x)),
    });
  return (
    <section className="space-y-2 border-t pt-4">
      <h3 className="font-semibold">{t("wizard.tariffs.title")}</h3>
      <p className="text-xs text-muted-foreground">
        {t("wizard.tariffs.hint")}
      </p>
      {s.tariffs.map((tr, i) => (
        <div
          key={i}
          className="grid grid-cols-2 items-end gap-2 rounded-lg border p-2 sm:grid-cols-[1.4fr_0.8fr_1fr_1fr_auto]"
        >
          <Field id={`wz-tn-${i}`} label={t("wizard.tariffs.name")}>
            <Input
              id={`wz-tn-${i}`}
              value={tr.name}
              maxLength={40}
              placeholder={t("wizard.tariffs.namePlaceholder")}
              onChange={(e) => update(i, { name: e.target.value })}
            />
          </Field>
          <Field id={`wz-tp-${i}`} label={t("wizard.tariffs.price")}>
            <Input
              id={`wz-tp-${i}`}
              type="number"
              min="0"
              step="0.5"
              value={tr.price}
              onChange={(e) => update(i, { price: e.target.value })}
            />
          </Field>
          <Field id={`wz-ts-${i}`} label={t("wizard.tariffs.from")}>
            <Input
              id={`wz-ts-${i}`}
              type="date"
              value={tr.starts}
              onChange={(e) => update(i, { starts: e.target.value })}
            />
          </Field>
          <Field id={`wz-te-${i}`} label={t("wizard.tariffs.to")}>
            <Input
              id={`wz-te-${i}`}
              type="date"
              value={tr.ends}
              onChange={(e) => update(i, { ends: e.target.value })}
            />
          </Field>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={t("wizard.remove")}
            onClick={() =>
              set({ tariffs: s.tariffs.filter((_, j) => j !== i) })
            }
          >
            <X className="size-4" />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="link"
        className="px-0"
        onClick={() =>
          set({
            tariffs: [
              ...s.tariffs,
              { name: "", price: "", starts: "", ends: "" },
            ],
          })
        }
      >
        {t("wizard.tariffs.add")}
      </Button>
    </section>
  );
}

// ---- step 4 --------------------------------------------------------------------------------

function StepDetails({
  s,
  set,
}: {
  s: WizardState;
  set: (p: Partial<WizardState>) => void;
}) {
  const { t } = useTranslation();
  const categoryLabel = useCategoryLabel();
  const categories = useCategories();
  const kind = KINDS.find((k) => k.id === s.type);
  const text = (
    id: string,
    key: keyof WizardState,
    label: TranslationKey,
    type = "text",
    placeholder?: string,
  ) => (
    <Field id={id} label={t(label)}>
      <Input
        id={id}
        type={type}
        value={String(s[key] ?? "")}
        placeholder={placeholder}
        min={type === "number" ? "0" : undefined}
        onChange={(e) => set({ [key]: e.target.value } as Partial<WizardState>)}
      />
    </Field>
  );
  const select = (
    id: string,
    key: keyof WizardState,
    label: TranslationKey,
    options: { value: string; label: string }[],
  ) => (
    <Field id={id} label={t(label)}>
      <ControlledSelect
        id={id}
        value={String(s[key] ?? "")}
        options={options}
        onChange={(v) => set({ [key]: v } as Partial<WizardState>)}
      />
    </Field>
  );
  const categoryOptions = (categories.data ?? []).map((c) => ({
    value: c.slug,
    label: categoryLabel(c.slug),
  }));

  return (
    <>
      <Heading
        title="wizard.det.heading"
        lead="wizard.det.lead"
        leadParams={{ kind: kind ? t(kind.label).toLowerCase() : "" }}
      />
      {s.type === "event" && (
        <>
          <div className="grid gap-x-4 sm:grid-cols-2">
            {text("wz-date", "date", "wizard.det.date", "date")}
            {text("wz-time", "time", "wizard.det.time", "time")}
          </div>
          {text("wz-place", "place", "wizard.det.place")}
          <div className="grid gap-x-4 sm:grid-cols-2">
            {text("wz-seats", "seats", "wizard.det.seats", "number", "20")}
            {select("wz-rec", "recurrence", "wizard.det.recurrence", [
              { value: "once", label: t("wizard.rec.once") },
              { value: "week", label: t("wizard.rec.week") },
              { value: "month", label: t("wizard.rec.month") },
            ])}
          </div>
          {select("wz-cat", "category", "wizard.det.category", categoryOptions)}
        </>
      )}
      {s.type === "course" && (
        <>
          <div className="grid gap-x-4 sm:grid-cols-2">
            {text("wz-date", "date", "wizard.det.firstSession", "date")}
            {text("wz-time", "time", "wizard.det.time", "time")}
          </div>
          <div className="grid gap-x-4 sm:grid-cols-2">
            {text("wz-ses", "sessions", "wizard.det.sessions", "number", "8")}
            {text("wz-seats", "seats", "wizard.det.seats", "number", "12")}
          </div>
          <div className="grid gap-x-4 sm:grid-cols-2">
            {select("wz-lvl", "level", "wizard.det.level", [
              { value: "beginner", label: t("wizard.level.beginner") },
              { value: "intermediate", label: t("wizard.level.intermediate") },
              { value: "advanced", label: t("wizard.level.advanced") },
              { value: "all", label: t("wizard.level.all") },
            ])}
            {select("wz-cl", "course_language", "wizard.det.courseLanguage", [
              { value: "fr", label: t("lang.fr") },
              { value: "en", label: t("lang.en") },
              { value: "es", label: t("lang.es") },
            ])}
          </div>
          {text("wz-place", "place", "wizard.det.place")}
          {select("wz-cat", "category", "wizard.det.category", categoryOptions)}
        </>
      )}
      {s.type === "service" && (
        <>
          <div className="grid gap-x-4 sm:grid-cols-2">
            {select("wz-mode", "service_mode", "wizard.det.mode", [
              { value: "onsite", label: t("wizard.mode.onsite") },
              { value: "visio", label: t("wizard.mode.visio") },
              { value: "home", label: t("wizard.mode.home") },
            ])}
            {text("wz-dur", "duration", "wizard.det.duration", "number", "60")}
          </div>
          {s.service_mode === "onsite" &&
            text("wz-place", "place", "wizard.det.addressIfOnsite")}
        </>
      )}
      {s.type === "product" && (
        <>
          <Label>{t("wizard.det.variants")}</Label>
          {s.variants.map((v, i) => (
            <div
              key={i}
              className="grid grid-cols-[minmax(0,1fr)_110px_44px] items-center gap-2"
            >
              <Input
                aria-label={t("wizard.det.variant", { n: i + 1 })}
                value={v.name}
                onChange={(e) =>
                  set({
                    variants: s.variants.map((x, j) =>
                      j === i ? { ...x, name: e.target.value } : x,
                    ),
                  })
                }
              />
              <Input
                type="number"
                min="0"
                aria-label={t("wizard.det.stock", { n: i + 1 })}
                value={v.stock}
                onChange={(e) =>
                  set({
                    variants: s.variants.map((x, j) =>
                      j === i ? { ...x, stock: e.target.value } : x,
                    ),
                  })
                }
              />
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label={t("wizard.remove")}
                onClick={() =>
                  set({ variants: s.variants.filter((_, j) => j !== i) })
                }
              >
                <X className="size-4" />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="link"
            className="px-0"
            onClick={() =>
              set({ variants: [...s.variants, { name: "", stock: "" }] })
            }
          >
            {t("wizard.det.addVariant")}
          </Button>
          {select("wz-ship", "delivery", "wizard.det.delivery", [
            { value: "pickup", label: t("wizard.delivery.pickup") },
            { value: "event", label: t("wizard.delivery.event") },
            { value: "post", label: t("wizard.delivery.post") },
          ])}
        </>
      )}
      {s.type === "deal" && (
        <>
          {text(
            "wz-cond",
            "conditions",
            "wizard.det.conditions",
            "text",
            t("wizard.det.conditionsPlaceholder"),
          )}
          {text("wz-until", "valid_until", "wizard.det.validUntil", "date")}
          {text("wz-place", "place", "wizard.det.address")}
        </>
      )}
    </>
  );
}

// ---- step 5 --------------------------------------------------------------------------------

function StepPublish({
  s,
  set,
}: {
  s: WizardState;
  set: (p: Partial<WizardState>) => void;
}) {
  const { t } = useTranslation();
  const checks = checklist(s);
  const done = checks.filter((c) => c.ok).length;
  return (
    <>
      <h2 className="font-serif text-2xl">{t("wizard.pub.heading")}</h2>
      <p className="text-muted-foreground">
        {t("wizard.pub.lead", { n: done, total: checks.length })}
      </p>
      <ul className="divide-y">
        {checks.map((c) => (
          <li key={c.label} className="flex items-center gap-3 py-2">
            <span
              className={cn(
                "grid size-6 shrink-0 place-items-center rounded-full",
                c.ok ? "bg-brand text-primary-foreground" : "bg-muted",
              )}
            >
              {c.ok && <Check className="size-3.5" />}
            </span>
            {t(c.label)}
          </li>
        ))}
      </ul>
      <label className="flex cursor-pointer items-start gap-3 rounded-xl border p-3">
        <Checkbox
          checked={s.attested}
          onCheckedChange={(v) => set({ attested: v === true })}
          className="mt-0.5 size-5"
        />
        <span>
          <b className="block">{t("wizard.pub.attest")}</b>
          <small className="text-sm text-muted-foreground">
            {t("wizard.pub.attestDetail")}
          </small>
        </span>
      </label>
    </>
  );
}

function Sent({
  result,
  moderated,
  busy,
  onDuplicate,
  onAnother,
}: {
  result: OfferDraftSubmitted;
  moderated: boolean;
  busy: boolean;
  onDuplicate: () => void;
  onAnother: () => void;
}) {
  const { t } = useTranslation();
  const published = result.status === "published";
  const stages: TranslationKey[] = [
    "wizard.status.draft",
    "wizard.status.review",
    "wizard.status.published",
  ];
  const current = published ? 2 : 1;
  return (
    <div className="space-y-5">
      <h2 className="font-serif text-2xl">
        {t(published ? "wizard.published.heading" : "wizard.sent.heading")}
      </h2>
      <p className="text-muted-foreground">
        {t(published ? "wizard.published.lead" : "wizard.sent.lead")}
      </p>
      {moderated && (
        <ol className="flex">
          {stages.map((label, i) => (
            <li
              key={label}
              className={cn(
                "flex flex-1 flex-col items-center gap-2 text-sm",
                i === current ? "font-semibold" : "text-muted-foreground",
              )}
            >
              <span
                className={cn(
                  "size-5 rounded-full",
                  i < current
                    ? "bg-primary"
                    : i === current
                      ? "bg-brand"
                      : "bg-muted",
                )}
              />
              {t(label)}
            </li>
          ))}
        </ol>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={onDuplicate} disabled={busy}>
          {t("wizard.duplicate")}
        </Button>
        <Button type="button" variant="outline" onClick={onAnother}>
          {t("wizard.another")}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {t("wizard.duplicateHint")}
      </p>
    </div>
  );
}

// ---- small pieces --------------------------------------------------------------------------

function Heading({
  title,
  lead,
  leadParams,
}: {
  title: TranslationKey;
  lead: TranslationKey;
  leadParams?: Record<string, string>;
}) {
  const { t } = useTranslation();
  return (
    <div>
      <h2 className="font-serif text-2xl">{t(title)}</h2>
      <p className="mt-1 text-muted-foreground">{t(lead, leadParams)}</p>
    </div>
  );
}

function Field({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

function Row({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex justify-between gap-3",
        strong && "text-base font-semibold text-primary",
      )}
    >
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

export function ControlledSelect({
  id,
  value,
  options,
  onChange,
}: {
  id?: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
}) {
  return (
    <Select value={value || undefined} onValueChange={onChange}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
