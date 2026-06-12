import * as React from "react";

import {
  DEFAULT_LOCALE,
  LOCALES,
  type Locale,
  type TranslationKey,
  translations,
} from "./translations";

interface I18nState {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: TranslationKey) => string;
}

const I18nContext = React.createContext<I18nState | null>(null);

const STORAGE_KEY = "newhere.locale";

function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}

function readStoredLocale(): Locale | null {
  if (typeof window === "undefined") return null;
  const stored = window.localStorage.getItem(STORAGE_KEY);
  return stored && isLocale(stored) ? stored : null;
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
      document.documentElement.lang = locale;
    }
  }, [locale]);

  const value = React.useMemo<I18nState>(
    () => ({
      locale,
      setLocale,
      t: (key) =>
        translations[locale][key] ?? translations[DEFAULT_LOCALE][key] ?? key,
    }),
    [locale, setLocale],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useTranslation(): I18nState {
  const ctx = React.useContext(I18nContext);
  if (!ctx)
    throw new Error("useTranslation must be used within <I18nProvider>");
  return ctx;
}

export { LOCALES, type Locale, isLocale };
