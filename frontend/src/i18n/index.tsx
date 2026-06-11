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

function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}

export function I18nProvider({
  children,
  initialLocale = DEFAULT_LOCALE,
}: {
  children: React.ReactNode;
  initialLocale?: Locale;
}) {
  const [locale, setLocale] = React.useState<Locale>(initialLocale);
  const value = React.useMemo<I18nState>(
    () => ({
      locale,
      setLocale,
      t: (key) =>
        translations[locale][key] ?? translations[DEFAULT_LOCALE][key] ?? key,
    }),
    [locale],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useTranslation(): I18nState {
  const ctx = React.useContext(I18nContext);
  if (!ctx)
    throw new Error("useTranslation must be used within <I18nProvider>");
  return ctx;
}

export { type Locale, isLocale };
