import * as React from "react";

import { useTranslation } from "@/i18n";
import {
  formatDate,
  formatDateRange,
  formatDateTime,
  formatDateTimeLong,
  formatNumber,
  formatPrice,
  formatMonthYear,
  formatTime,
} from "@/lib/format";

/**
 * The formatters, bound to the current UI locale (ADR-083).
 *
 * Components call `const f = useFormat()` and then `f.dateTime(x)` — no screen passes a locale
 * around, and none can accidentally fall back to the browser's.
 */
export function useFormat() {
  const { locale } = useTranslation();
  return React.useMemo(
    () => ({
      locale,
      date: (v: string | Date | null | undefined) => formatDate(v, locale),
      dateTime: (v: string | Date | null | undefined) =>
        formatDateTime(v, locale),
      dateTimeLong: (v: string | Date | null | undefined) =>
        formatDateTimeLong(v, locale),
      time: (v: string | Date | null | undefined) => formatTime(v, locale),
      range: (
        start: string | Date | null | undefined,
        end: string | Date | null | undefined,
      ) => formatDateRange(start, end, locale),
      price: (cents: number | null | undefined, currency?: string | null) =>
        formatPrice(cents, locale, currency),
      number: (value: number) => formatNumber(value, locale),
      monthYear: (year: number, month: number) =>
        formatMonthYear(year, month, locale),
    }),
    [locale],
  );
}
