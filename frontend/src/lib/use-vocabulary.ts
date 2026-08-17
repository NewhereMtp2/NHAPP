import * as React from "react";

import { useTranslation, type TranslationKey } from "@/i18n";
import { messages } from "@/i18n/messages";
import type { VocabItem } from "@/lib/constants";

/**
 * Translate a controlled-vocabulary value (ADR-083).
 *
 * `label("contentStatus", "pending_review")` → "En attente de validation". An unknown value
 * renders as-is rather than blank: a new backend enum value shows up untranslated instead of
 * silently disappearing from a table cell.
 */
export function useVocabulary() {
  const { t } = useTranslation();

  const label = React.useCallback(
    (prefix: string, value: string | null | undefined): string => {
      if (!value) return "";
      const key = `${prefix}.${value}` as TranslationKey;
      return key in messages ? t(key) : value;
    },
    [t],
  );

  /** Translate a list for a <Select>, dropping staff-only entries unless allowed. */
  const options = React.useCallback(
    (items: VocabItem[], { includeStaffOnly = false } = {}) =>
      items
        .filter((i) => includeStaffOnly || !i.staffOnly)
        .map((i) => ({ value: i.value, label: t(i.labelKey) })),
    [t],
  );

  return React.useMemo(() => ({ label, options }), [label, options]);
}
