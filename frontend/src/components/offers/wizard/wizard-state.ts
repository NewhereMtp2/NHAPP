import { CalendarDays, GraduationCap, Headset, Shirt, Tag } from "lucide-react";

import type { TranslationKey } from "@/i18n";

// The offer wizard's own state (ADR-102), saved as-is in `offer_drafts.state`. The backend
// (services/offer_wizard.py) reads the same keys when the draft is submitted.

export type Kind = "event" | "course" | "service" | "product" | "deal";
export type Payment = "free" | "app" | "onsite";
export type Lang = "fr" | "en" | "es";

export interface Tariff {
  name: string;
  price: string;
  starts: string;
  ends: string;
}

export interface WizardState {
  step: number;
  type: Kind | "";
  title: string;
  keywords: string;
  desc: Record<Lang, string>;
  lang: Lang;
  photo_url: string;
  payment: Payment;
  price: string;
  price_max: string;
  discount: string;
  vat_override: boolean;
  vat_rate: string;
  tariffs: Tariff[];
  date: string;
  time: string;
  place: string;
  seats: string;
  recurrence: "once" | "week" | "month";
  category: string;
  sessions: string;
  level: string;
  course_language: string;
  service_mode: "onsite" | "visio" | "home";
  duration: string;
  variants: { name: string; stock: string }[];
  delivery: "pickup" | "event" | "post";
  conditions: string;
  valid_until: string;
  attested: boolean;
}

export const KINDS: {
  id: Kind;
  icon: typeof Tag;
  label: TranslationKey;
  example: TranslationKey;
  cta: TranslationKey;
}[] = [
  {
    id: "event",
    icon: CalendarDays,
    label: "wizard.kind.event",
    example: "wizard.kind.event.ex",
    cta: "wizard.cta.event",
  },
  {
    id: "course",
    icon: GraduationCap,
    label: "wizard.kind.course",
    example: "wizard.kind.course.ex",
    cta: "wizard.cta.course",
  },
  {
    id: "service",
    icon: Headset,
    label: "wizard.kind.service",
    example: "wizard.kind.service.ex",
    cta: "wizard.cta.service",
  },
  {
    id: "product",
    icon: Shirt,
    label: "wizard.kind.product",
    example: "wizard.kind.product.ex",
    cta: "wizard.cta.product",
  },
  {
    id: "deal",
    icon: Tag,
    label: "wizard.kind.deal",
    example: "wizard.kind.deal.ex",
    cta: "wizard.cta.deal",
  },
];

/** Which kinds a wizard entry point offers (client feedback 2026-12-14): « Événements » creates
 * events and classes; « Services & Produits » creates services, products and deals. */
export type Scope = "events" | "offers";
export const SCOPE_KINDS: Record<Scope, Kind[]> = {
  events: ["event", "course"],
  offers: ["service", "product", "deal"],
};

export function scopeOf(kind: Kind | ""): Scope | null {
  if (!kind) return null;
  return SCOPE_KINDS.events.includes(kind) ? "events" : "offers";
}

export const STEPS: TranslationKey[] = [
  "wizard.step.type",
  "wizard.step.essentials",
  "wizard.step.price",
  "wizard.step.details",
  "wizard.step.publish",
];

export function blankState(defaultAddress = ""): WizardState {
  return {
    step: 0,
    type: "",
    title: "",
    keywords: "",
    desc: { fr: "", en: "", es: "" },
    lang: "fr",
    photo_url: "",
    payment: "free",
    price: "",
    price_max: "",
    discount: "",
    vat_override: false,
    vat_rate: "none",
    tariffs: [],
    date: "",
    time: "",
    place: defaultAddress,
    seats: "",
    recurrence: "once",
    category: "",
    sessions: "",
    level: "beginner",
    course_language: "fr",
    service_mode: "onsite",
    duration: "60",
    variants: [
      { name: "S", stock: "10" },
      { name: "M", stock: "15" },
      { name: "L", stock: "10" },
    ],
    delivery: "pickup",
    conditions: "",
    valid_until: "",
    attested: false,
  };
}

/** A saved draft merged over the defaults, so fields added later never come back undefined. */
export function fromSaved(
  saved: object | undefined,
  defaultAddress = "",
): WizardState {
  const base = blankState(defaultAddress);
  const s = (saved ?? {}) as Partial<WizardState>;
  return { ...base, ...s, desc: { ...base.desc, ...(s.desc ?? {}) } };
}

/** Changing the kind midway keeps title, photo and description; kind-specific fields reset
 * (spec §6). */
export function switchKind(s: WizardState, kind: Kind): WizardState {
  const fresh = blankState(s.place);
  return {
    ...fresh,
    step: s.step,
    type: kind,
    title: s.title,
    keywords: s.keywords,
    desc: s.desc,
    lang: s.lang,
    photo_url: s.photo_url,
    payment: kind === "deal" ? "onsite" : s.payment,
    price: s.price,
  };
}

export function parsePrice(v: string): number {
  const n = parseFloat(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
}

export interface Check {
  ok: boolean;
  label: TranslationKey;
}

/** The encouraging checklist (spec §5 step 5) — informative, never blocking. */
export function checklist(s: WizardState): Check[] {
  const practical =
    s.type === "product"
      ? s.variants.some((v) => Number(v.stock) > 0)
      : s.type === "service"
        ? Boolean(s.service_mode)
        : s.type === "deal"
          ? Boolean(s.valid_until)
          : Boolean(s.date);
  return [
    { ok: Boolean(s.title.trim()), label: "wizard.check.title" },
    { ok: Boolean(s.photo_url), label: "wizard.check.photo" },
    { ok: s.desc.fr.trim().length > 60, label: "wizard.check.description" },
    {
      ok: Boolean(s.desc.en.trim() && s.desc.es.trim()),
      label: "wizard.check.translations",
    },
    s.type === "deal"
      ? { ok: Boolean(s.discount.trim()), label: "wizard.check.discount" }
      : {
          ok: s.payment === "free" || parsePrice(s.price) > 0,
          label: "wizard.check.price",
        },
    { ok: practical, label: "wizard.check.practical" },
  ];
}

/** What actually blocks the submit — mirrors `missing_fields` server-side. */
export function blockers(s: WizardState): TranslationKey[] {
  const out: TranslationKey[] = [];
  if (!s.title.trim()) out.push("wizard.check.title");
  if (s.type === "deal" && !s.discount.trim())
    out.push("wizard.check.discount");
  if (s.type !== "deal" && s.payment !== "free" && !(parsePrice(s.price) > 0))
    out.push("wizard.check.price");
  if ((s.type === "event" || s.type === "course") && (!s.date || !s.category))
    out.push("wizard.check.practical");
  return out;
}
