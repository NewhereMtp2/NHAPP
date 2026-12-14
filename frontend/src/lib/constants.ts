// Shared display vocabularies (kept in sync with the backend controlled lists).
//
// Each entry pairs the wire value — which is the contract and never changes — with the message
// key that renders it (ADR-083). Screens translate through `useVocabulary()` rather than reading
// a hardcoded label map, which is how raw values like `monthly` and `pending_review` used to end
// up on screen in the back-office.

import type { TranslationKey } from "@/i18n";

export interface VocabItem {
  value: string;
  labelKey: TranslationKey;
  staffOnly?: boolean;
  emoji?: string; // shown before the label on the onboarding chips (ADR-101)
}

export const OFFER_TYPES: VocabItem[] = [
  { value: "local_promotion", labelKey: "offerType.local_promotion" },
  { value: "partner_service", labelKey: "offerType.partner_service" },
  // NewHere-only: the partner supplies the URL off-band, NewHere enters it. Hidden from the
  // partner form and refused server-side (services/offers.STAFF_ONLY_OFFER_TYPES).
  {
    value: "affiliate_link",
    labelKey: "offerType.affiliate_link",
    staffOnly: true,
  },
];

export const RELATIONSHIP_TYPES: VocabItem[] = [
  { value: "friend", labelKey: "relationship.friend" },
  { value: "pro", labelKey: "relationship.pro" },
  { value: "romantic", labelKey: "relationship.romantic" },
];

// Subscription plans (ADR-016): monthly or 6-month, no free tier/trial.
export const PLANS: VocabItem[] = [
  { value: "monthly", labelKey: "plan.monthly" },
  { value: "semiannual", labelKey: "plan.semiannual" },
];

// Content lifecycle (events + offers, ADR-072).
export const CONTENT_STATUSES: VocabItem[] = [
  { value: "draft", labelKey: "contentStatus.draft" },
  { value: "pending_review", labelKey: "contentStatus.pending_review" },
  { value: "published", labelKey: "contentStatus.published" },
  { value: "rejected", labelKey: "contentStatus.rejected" },
  { value: "archived", labelKey: "contentStatus.archived" },
];

// Why someone reports another member (ADR-024/079).
export const REPORT_REASONS: VocabItem[] = [
  { value: "harassment", labelKey: "reportReason.harassment" },
  { value: "inappropriate", labelKey: "reportReason.inappropriate" },
  { value: "spam", labelKey: "reportReason.spam" },
  { value: "other", labelKey: "reportReason.other" },
];

// Supported content/spoken languages (ADR-022). Used for the partner's spoken-languages
// picker and its read-only display on events. Endonyms — a language names itself.
export const LANGUAGES: VocabItem[] = [
  { value: "fr", labelKey: "lang.fr", emoji: "🇫🇷" },
  { value: "en", labelKey: "lang.en", emoji: "🇬🇧" },
  { value: "es", labelKey: "lang.es", emoji: "🇪🇸" },
];

// Where a member stands in their move (ADR-090). Wire values = backend ARRIVAL_SITUATIONS.
export const ARRIVAL_SITUATIONS: VocabItem[] = [
  { value: "considering", labelKey: "beta.situation.considering" },
  { value: "planning", labelKey: "beta.situation.planning" },
  { value: "arrived", labelKey: "beta.situation.arrived" },
];

// Arrival referential (ADR-091). Wire values = backend services/onboarding.py.
export const SITUATIONS: VocabItem[] = [
  { value: "student", labelKey: "onboarding.situation.student", emoji: "🎓" },
  { value: "employee", labelKey: "onboarding.situation.employee", emoji: "💼" },
  {
    value: "self_employed",
    labelKey: "onboarding.situation.self_employed",
    emoji: "🚀",
  },
  {
    value: "job_seeker",
    labelKey: "onboarding.situation.job_seeker",
    emoji: "🔎",
  },
  { value: "family", labelKey: "onboarding.situation.family", emoji: "👨‍👩‍👧" },
  { value: "retired", labelKey: "onboarding.situation.retired", emoji: "🌴" },
  { value: "other", labelKey: "onboarding.situation.other", emoji: "✏️" },
];

export const PRIORITY_NEEDS: VocabItem[] = [
  { value: "housing", labelKey: "onboarding.need.housing", emoji: "🏠" },
  { value: "paperwork", labelKey: "onboarding.need.paperwork", emoji: "📄" },
  { value: "health", labelKey: "onboarding.need.health", emoji: "🩺" },
  { value: "mobility", labelKey: "onboarding.need.mobility", emoji: "🚲" },
  { value: "employment", labelKey: "onboarding.need.employment", emoji: "💼" },
  { value: "social", labelKey: "onboarding.need.social", emoji: "🤝" },
  { value: "other", labelKey: "onboarding.need.other", emoji: "✏️" },
];

// Contact channels a member may share with their connections (ADR-090). Wire values = backend
// CONTACT_CHANNELS.
export const CONTACT_CHANNELS: VocabItem[] = [
  { value: "email", labelKey: "beta.contact.email" },
  { value: "phone", labelKey: "beta.contact.phone" },
  { value: "whatsapp", labelKey: "beta.contact.whatsapp" },
  { value: "telegram", labelKey: "beta.contact.telegram" },
  { value: "instagram", labelKey: "beta.contact.instagram" },
];

// Beta plans (ADR-090): Gratuite is the live one; Premium/Coaching are announced, not sold yet.
export const BETA_PLANS = [
  {
    value: "free",
    labelKey: "beta.plans.free",
    features: [
      "beta.plans.free.f1",
      "beta.plans.free.f2",
      "beta.plans.free.f3",
    ],
    available: true,
  },
  {
    value: "premium",
    labelKey: "beta.plans.premium",
    features: [
      "beta.plans.premium.f1",
      "beta.plans.premium.f2",
      "beta.plans.premium.f3",
    ],
    available: false,
  },
  {
    value: "coaching",
    labelKey: "beta.plans.coaching",
    features: [
      "beta.plans.coaching.f1",
      "beta.plans.coaching.f2",
      "beta.plans.coaching.f3",
    ],
    available: false,
  },
] as const satisfies readonly {
  value: string;
  labelKey: TranslationKey;
  features: readonly TranslationKey[];
  available: boolean;
}[];
