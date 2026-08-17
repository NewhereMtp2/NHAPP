// User-facing messages keyed by the backend's stable Problem Details `code` (ADR-035/045).
// Translated fr/en/es (ADR-083): the text lives in `i18n/messages/errors.ts` under `error.<code>`.
// Falls back to the server's detail/title, then to a generic message.

import { translate, type TranslationKey } from "@/i18n";
import { messages } from "@/i18n/messages";
import { standaloneLocale } from "@/i18n/standalone";
import type { Locale } from "@/i18n/types";
import { ApiError } from "@/lib/api";

/**
 * Human message for any thrown value, preferring the typed backend code.
 *
 * `locale` is optional so the many call sites inside `onError` callbacks — which have no hook
 * context of their own — keep working; they get the stored locale, which is the one the user is
 * actually looking at.
 */
export function errorMessage(err: unknown, locale?: Locale): string {
  const loc = locale ?? standaloneLocale();
  if (err instanceof ApiError) {
    const key = `error.${err.problem.code}` as TranslationKey;
    if (key in messages) return translate(loc, key);
    return err.problem.detail ?? err.problem.title;
  }
  if (err instanceof Error) return err.message;
  return translate(loc, "state.error");
}
