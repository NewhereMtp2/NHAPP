import { ArrowRight } from "lucide-react";
import { Link, useOutletContext } from "react-router";

import { CreateOfferCta } from "@/components/offers/wizard/create-offer-cta";
import { Card } from "@/components/ui/card";
import { type TranslationKey, useTranslation } from "@/i18n";
import type { PartnerOutletContext } from "@/routes/partner/layout";

// Partner home (client feedback 2026-12-14): a friendlier entry point — one emoji card per
// space, with a line saying what you do there, and « Créer une offre » up front.
const CARDS: {
  to: string;
  emoji: string;
  title: TranslationKey;
  hint: TranslationKey;
}[] = [
  {
    to: "events",
    emoji: "📅",
    title: "partner.events.title",
    hint: "partner.home.eventsHint",
  },
  {
    to: "offers",
    emoji: "🛍️",
    title: "partner.offers.title",
    hint: "partner.home.offersHint",
  },
  {
    to: "coupons",
    emoji: "🎟️",
    title: "partner.home.coupons",
    hint: "partner.home.couponsHint",
  },
  {
    to: "profile",
    emoji: "🏠",
    title: "partner.profile.title",
    hint: "partner.home.profileHint",
  },
  {
    to: "partnership",
    emoji: "🤝",
    title: "nav.partner.partnership",
    hint: "partner.home.partnershipHint",
  },
  {
    to: "exports",
    emoji: "📊",
    title: "nav.exports",
    hint: "partner.home.exportsHint",
  },
];

export default function PartnerDashboardRoute() {
  const { t } = useTranslation();
  const { partner } = useOutletContext<PartnerOutletContext>();
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-serif text-3xl leading-tight">
          {t("partner.home.hello", { name: partner.name })} 👋
        </h1>
        <p className="text-muted-foreground">{t("partner.home.lead")}</p>
      </div>

      <CreateOfferCta hint="partner.home.createHint" />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {CARDS.map((c) => (
          <Card
            key={c.to}
            className="p-0 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
          >
            <Link to={c.to} className="flex h-full items-start gap-4 p-5">
              <span
                className="grid size-12 shrink-0 place-items-center rounded-xl bg-secondary text-2xl"
                aria-hidden
              >
                {c.emoji}
              </span>
              <span className="min-w-0 flex-1">
                <b className="block font-semibold">{t(c.title)}</b>
                <span className="text-sm text-muted-foreground">
                  {t(c.hint)}
                </span>
              </span>
              <ArrowRight className="mt-1 size-4 shrink-0 text-muted-foreground" />
            </Link>
          </Card>
        ))}
      </div>
    </div>
  );
}
