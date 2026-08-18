import partnershipEn from "@/content/partnership.en.md?raw";
import partnershipEs from "@/content/partnership.es.md?raw";
import partnershipFr from "@/content/partnership.fr.md?raw";

import { Card } from "@/components/ui/card";
import { useTranslation } from "@/i18n";
import type { Locale } from "@/i18n/types";
import { Markdown } from "@/lib/markdown";

// "Notre partenariat" (ADR-089): the page a partner reads to understand the deal. Its content is
// three Markdown files in the repo, one per locale — bundled at build time, so dropping in the
// final FAQ is editing a `.md`, not shipping a feature.
const CONTENT: Record<Locale, string> = {
  fr: partnershipFr,
  en: partnershipEn,
  es: partnershipEs,
};

export default function PartnerPartnershipRoute() {
  const { locale } = useTranslation();
  return (
    <Card className="p-4 shadow-sm sm:p-6">
      <Markdown source={CONTENT[locale] ?? CONTENT.fr} className="space-y-4" />
    </Card>
  );
}
