import { ArrowRight } from "lucide-react";
import { Link } from "react-router";

import { type TranslationKey, useTranslation } from "@/i18n";

import type { Scope } from "./wizard-state";

// The big « ✨ Créer une offre » banner (client feedback 2026-12-14) at the top of the partner
// home, « Événements » and « Services & Produits ». `scope` limits the wizard to that page's kinds.
export function CreateOfferCta({
  to = "/partner/create",
  scope,
  hint,
}: {
  to?: string;
  scope?: Scope;
  hint: TranslationKey;
}) {
  const { t } = useTranslation();
  return (
    <Link
      to={scope ? `${to}?scope=${scope}` : to}
      className="flex items-center justify-between gap-4 rounded-2xl bg-primary p-5 text-primary-foreground shadow-sm transition hover:opacity-95"
    >
      <span className="flex items-center gap-4">
        <span className="text-4xl" aria-hidden>
          ✨
        </span>
        <span>
          <b className="block font-serif text-xl">{t("nav.create")}</b>
          <span className="text-sm opacity-90">{t(hint)}</span>
        </span>
      </span>
      <ArrowRight className="size-5 shrink-0" />
    </Link>
  );
}
