import * as React from "react";

import { messages, type TranslationKey } from "./messages";
import { standaloneLocale } from "./standalone";
import {
  DEFAULT_LOCALE,
  isLocale,
  LOCALES,
  type Locale,
  type TParams,
} from "./types";

export type TFunction = (key: TranslationKey, params?: TParams) => string;

interface I18nState {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: TFunction;
}

const I18nContext = React.createContext<I18nState | null>(null);

const STORAGE_KEY = "newhere.locale";

function readStoredLocale(): Locale | null {
  if (typeof window === "undefined") return null;
  const stored = window.localStorage.getItem(STORAGE_KEY);
  return stored && isLocale(stored) ? stored : null;
}

/**
 * Resolve one message.
 *
 * `{name}` placeholders are replaced from `params`. A message may carry two plural forms
 * separated by `|` ("{count} place restante|{count} places restantes"); the form is chosen by
 * `Intl.PluralRules`, so French keeps the singular at 0 while English switches to the plural —
 * which is why this is not a naive `count > 1` test.
 */
export function translate(
  locale: Locale,
  key: TranslationKey,
  params?: TParams,
): string {
  const entry = messages[key];
  if (!entry) return key; // unknown key: show it rather than an empty gap
  let text = entry[locale] || entry[DEFAULT_LOCALE];

  if (text.includes("|")) {
    const [one, other] = text.split("|");
    const count = Number(params?.count ?? 0);
    text =
      new Intl.PluralRules(locale).select(count) === "one"
        ? one
        : (other ?? one);
  }
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in params ? String(params[name]) : whole,
  );
}

export function I18nProvider({
  children,
  initialLocale = DEFAULT_LOCALE,
}: {
  children: React.ReactNode;
  initialLocale?: Locale;
}) {
  // Guest persistence: a previously chosen locale survives reloads via localStorage; for a
  // signed-in user, <LocaleSync> later overrides this from users.locale (ADR-022).
  const [locale, setLocaleState] = React.useState<Locale>(
    () => readStoredLocale() ?? initialLocale,
  );

  const setLocale = React.useCallback((next: Locale) => {
    setLocaleState(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEY, next);
    }
  }, []);

  React.useEffect(() => {
    if (typeof document !== "undefined") {
      // Keep <html lang> honest: screen readers and browser translation both key off it.
      document.documentElement.lang = locale;
    }
  }, [locale]);

  const value = React.useMemo<I18nState>(
    () => ({
      locale,
      setLocale,
      t: (key, params) => translate(locale, key, params),
    }),
    [locale, setLocale],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/**
 * Translation for the current locale.
 *
 * Outside a provider this degrades to the stored locale instead of throwing. Nearly every
 * component now translates, so a missing provider used to turn a subtree — a portal, an error
 * boundary, a unit test — into a blank crash rather than a page in French. `<I18nProvider>` is
 * mounted once at the root; `setLocale` is simply a no-op without it, since there is nothing to
 * re-render.
 */
export function useTranslation(): I18nState {
  const ctx = React.useContext(I18nContext);
  const fallbackLocale = standaloneLocale();
  const fallback = React.useMemo<I18nState>(
    () => ({
      locale: fallbackLocale,
      setLocale: () => {},
      t: (key, params) => translate(fallbackLocale, key, params),
    }),
    [fallbackLocale],
  );
  return ctx ?? fallback;
}

export { LOCALES, DEFAULT_LOCALE, type Locale, isLocale, type TranslationKey };
