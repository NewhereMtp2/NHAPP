// Shared display vocabularies (kept in sync with the backend controlled lists).

export const OFFER_TYPES: { value: string; label: string; staffOnly?: boolean }[] =
  [
    { value: "local_promotion", label: "Promo locale" },
    { value: "partner_service", label: "Service partenaire" },
    // NewHere-only: the partner supplies the URL off-band, NewHere enters it. Hidden from the
    // partner form and refused server-side (services/offers.STAFF_ONLY_OFFER_TYPES).
    { value: "affiliate_link", label: "Lien affilié", staffOnly: true },
  ];
export const OFFER_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  OFFER_TYPES.map((t) => [t.value, t.label]),
);

export const RELATIONSHIP_TYPES: { value: string; label: string }[] = [
  { value: "friend", label: "Ami" },
  { value: "pro", label: "Pro" },
  { value: "romantic", label: "Romantique" },
];
export const RELATIONSHIP_LABELS: Record<string, string> = Object.fromEntries(
  RELATIONSHIP_TYPES.map((t) => [t.value, t.label]),
);

// Subscription plans (ADR-016): monthly or 6-month, no free tier/trial.
export const PLAN_LABELS: Record<string, string> = {
  monthly: "mensuel",
  semiannual: "6 mois",
};

// Content lifecycle labels (events + offers, ADR-072).
export const CONTENT_STATUS_LABELS: Record<string, string> = {
  draft: "Brouillon",
  pending_review: "En attente de validation",
  published: "Publié",
  rejected: "Refusé",
  archived: "Archivé",
};

// Supported content/spoken languages (ADR-022). Used for the partner's spoken-languages
// picker and its read-only display on events.
export const LANGUAGES: { value: string; label: string }[] = [
  { value: "fr", label: "Français" },
  { value: "en", label: "English" },
  { value: "es", label: "Español" },
];
export const LANGUAGE_LABELS: Record<string, string> = Object.fromEntries(
  LANGUAGES.map((l) => [l.value, l.label]),
);
