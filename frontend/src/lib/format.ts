import type { Locale } from "@/i18n/types";

/**
 * Locale-aware formatting of the values the UI shows over and over: dates, times, money.
 *
 * Two problems this fixes (ADR-083). Screens were calling `toLocaleString(undefined, …)`, which
 * follows the *browser's* locale, so a French member on an English browser read English dates —
 * and detail screens were printing the raw API string (`31/08/2026 19:05:00`, seconds included),
 * which is a database value, not a date a person reads.
 *
 * Every helper takes the app locale explicitly; `useFormat()` binds it for components.
 */

const BCP47: Record<Locale, string> = { fr: "fr-FR", en: "en-GB", es: "es-ES" };

function asDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "lun. 31 août, 19:05" — the compact form used on cards and lists. */
export function formatDateTime(
  value: string | Date | null | undefined,
  locale: Locale,
): string {
  const d = asDate(value);
  if (!d) return "";
  return new Intl.DateTimeFormat(BCP47[locale], {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

/** "lundi 31 août 2026 à 19:05" — the long form for a detail page or an email recap. */
export function formatDateTimeLong(
  value: string | Date | null | undefined,
  locale: Locale,
): string {
  const d = asDate(value);
  if (!d) return "";
  return new Intl.DateTimeFormat(BCP47[locale], {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

/** "31 août 2026" — no time, for anything dateless like a subscription period end. */
/** "janvier 2027" — a month + year, e.g. the arrival month (ADR-091). Built from (year, month)
 * so no timezone can shift it to the previous month. */
export function formatMonthYear(
  year: number,
  month: number,
  locale: Locale,
): string {
  return new Intl.DateTimeFormat(BCP47[locale], {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

export function formatDate(
  value: string | Date | null | undefined,
  locale: Locale,
): string {
  const d = asDate(value);
  if (!d) return "";
  return new Intl.DateTimeFormat(BCP47[locale], {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

/** "19:05" */
export function formatTime(
  value: string | Date | null | undefined,
  locale: Locale,
): string {
  const d = asDate(value);
  if (!d) return "";
  return new Intl.DateTimeFormat(BCP47[locale], {
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

/** A date range on one line: same day collapses to "lun. 31 août, 19:05 – 22:00". */
export function formatDateRange(
  start: string | Date | null | undefined,
  end: string | Date | null | undefined,
  locale: Locale,
): string {
  const from = formatDateTime(start, locale);
  const s = asDate(start);
  const e = asDate(end);
  if (!from || !e || !s) return from;
  const sameDay = s.toDateString() === e.toDateString();
  return sameDay
    ? `${from} – ${formatTime(e, locale)}`
    : `${from} – ${formatDateTime(e, locale)}`;
}

/** "18,00 €" — cents to a localized amount. EUR is the only currency at MVP. */
export function formatPrice(
  cents: number | null | undefined,
  locale: Locale,
  currency: string | null | undefined = "eur",
): string {
  const value = (cents ?? 0) / 100;
  try {
    return new Intl.NumberFormat(BCP47[locale], {
      style: "currency",
      currency: (currency ?? "eur").toUpperCase(),
    }).format(value);
  } catch {
    // Unknown currency code from the API — don't blow up a card over it.
    return `${value.toFixed(2)} ${(currency ?? "eur").toUpperCase()}`;
  }
}

/** Whole number with locale grouping ("1 234"). */
export function formatNumber(value: number, locale: Locale): string {
  return new Intl.NumberFormat(BCP47[locale]).format(value);
}
