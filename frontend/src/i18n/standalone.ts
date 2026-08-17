import { DEFAULT_LOCALE, isLocale, type Locale } from "./types";

/**
 * The current locale, read without React context.
 *
 * For the handful of places that render *outside* `<I18nProvider>` — the root error boundary
 * replaces the whole tree, so the hook is unavailable exactly when you most need a readable
 * message (ADR-083). Same storage key as the provider.
 */
export function standaloneLocale(): Locale {
  if (typeof window === "undefined") return DEFAULT_LOCALE;
  const stored = window.localStorage.getItem("newhere.locale");
  return stored && isLocale(stored) ? stored : DEFAULT_LOCALE;
}
