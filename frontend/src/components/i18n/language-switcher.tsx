import { LOCALES, type Locale, useTranslation } from "@/i18n";

// Native <select> on purpose — design/UX comes later (plomberie i18n). Persistence to the
// account is the parent's concern via onChange (guests rely on localStorage only).
export function LanguageSwitcher({
  onChange,
  className,
}: {
  onChange?: (locale: Locale) => void;
  className?: string;
}) {
  const { locale, setLocale, t } = useTranslation();
  return (
    <select
      aria-label={t("language.label")}
      value={locale}
      onChange={(e) => {
        const next = e.target.value as Locale;
        setLocale(next);
        onChange?.(next);
      }}
      className={
        className ?? "rounded-md border bg-background px-1 py-0.5 text-sm"
      }
    >
      {LOCALES.map((l) => (
        <option key={l} value={l}>
          {l.toUpperCase()}
        </option>
      ))}
    </select>
  );
}
