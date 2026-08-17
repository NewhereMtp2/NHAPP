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
}

export const OFFER_TYPES: VocabItem[] = [
  { value: "local_promotion", labelKey: "offerType.local_promotion" },
  { value: "partner_service", labelKey: "offerType.partner_service" },
  // NewHere-only: the partner supplies the URL off-band, NewHere enters it. Hidden from the
  // partner form and refused server-side (services/offers.STAFF_ONLY_OFFER_TYPES).
  { value: "affiliate_link", labelKey: "offerType.affiliate_link", staffOnly: true },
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
  { value: "fr", labelKey: "lang.fr" },
  { value: "en", labelKey: "lang.en" },
  { value: "es", labelKey: "lang.es" },
];
