import * as React from "react";

import { useTranslation, type TranslationKey } from "@/i18n";
import { messages } from "@/i18n/messages";
import { useCategories } from "@/lib/queries";

/**
 * Resolve a category slug to a label in the current language (ADR-083).
 *
 * Order: the translated taxonomy → the API's own (French) label → a prettified slug. That last
 * fallback is what the UI used to show everywhere, which is why event tags read `tech` and
 * `outdoor` next to a profile listing "Plein air".
 */
export function useCategoryLabel() {
  const { t } = useTranslation();
  const categories = useCategories();
  const apiLabels = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories.data ?? []) map.set(c.slug, c.label);
    return map;
  }, [categories.data]);

  return React.useCallback(
    (slug: string | null | undefined): string => {
      if (!slug) return "";
      const key = `category.${slug}` as TranslationKey;
      if (key in messages) return t(key);
      const fromApi = apiLabels.get(slug);
      if (fromApi) return fromApi;
      const pretty = slug.replace(/-/g, " ");
      return pretty.charAt(0).toUpperCase() + pretty.slice(1);
    },
    [t, apiLabels],
  );
}
