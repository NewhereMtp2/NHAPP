import type { Messages } from "../types";

/**
 * The controlled taxonomy, translated (ADR-019/083).
 *
 * `categories.label` in Postgres is one French string, and the API has no per-locale label. The
 * taxonomy is deliberately small and its slugs are stable, so translating it here beats adding a
 * translations table for ten rows. It also ends the two-vocabularies problem the audit found: the
 * profile showed "Plein air" while event tags showed the raw `outdoor`.
 *
 * An unknown slug falls back to the API label, so adding a category server-side never blanks a
 * filter — it just shows up untranslated until a line lands here.
 */
export const categories = {
  "category.concert": { fr: "Concert", en: "Concert", es: "Concierto" },
  "category.networking": {
    fr: "Networking",
    en: "Networking",
    es: "Networking",
  },
  "category.sport": { fr: "Sport", en: "Sport", es: "Deporte" },
  "category.outdoor": { fr: "Plein air", en: "Outdoors", es: "Aire libre" },
  "category.walks": { fr: "Balades", en: "Walks", es: "Paseos" },
  "category.hikes": { fr: "Randonnées", en: "Hikes", es: "Senderismo" },
  "category.food": {
    fr: "Food & drink",
    en: "Food & drink",
    es: "Comida y bebida",
  },
  "category.art": {
    fr: "Art & culture",
    en: "Arts & culture",
    es: "Arte y cultura",
  },
  "category.tech": { fr: "Tech", en: "Tech", es: "Tecnología" },
  "category.lgbt": { fr: "LGBTQ+", en: "LGBTQ+", es: "LGBTQ+" },
  "category.family": { fr: "Famille", en: "Family", es: "Familia" },
  "category.nightlife": {
    fr: "Vie nocturne",
    en: "Nightlife",
    es: "Vida nocturna",
  },
} satisfies Messages;
