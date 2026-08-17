// Multilingual fr/en/es (ADR-022/083). users.locale drives the UI language.
//
// A message is declared ONCE, with its three translations side by side, rather than as three
// parallel per-locale dictionaries: `satisfies Messages` then makes a missing translation a
// compile error instead of a silent French string leaking into the English UI — which is exactly
// how the app ended up with an English nav over French content.

export const LOCALES = ["fr", "en", "es"] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "fr";

/** One message in every supported language. */
export type Message = Record<Locale, string>;

/** A domain's message catalogue: key → the three translations. */
export type Messages = Record<string, Message>;

/** Values interpolated into `{placeholders}`. */
export type TParams = Record<string, string | number>;

export function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}
