import { ExternalLink, Gift } from "lucide-react";

import { PublisherBadge } from "@/components/publisher-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useTranslation } from "@/i18n";
import { memberPriceCents } from "@/lib/pricing";
import { type OfferSummary, useIsPremium } from "@/lib/queries";
import { useFormat } from "@/lib/use-format";
import { useVocabulary } from "@/lib/use-vocabulary";

// Member-facing offer card. Photo-forward, editorial (Boulevard, ADR-063): cover + floating
// −X%/🎁 pills, mono type/validity kicker, serif title. `onUse` opens the redeem modal.
export function OfferCard({
  offer,
  onUse,
}: {
  offer: OfferSummary;
  onUse: (offer: OfferSummary) => void;
}) {
  const { t } = useTranslation();
  const f = useFormat();
  const vocab = useVocabulary();
  const used = offer.my_times_used > 0;
  // Discounts are a Premium perk in the Beta (ADR-090): a free-tier member sees them as what
  // Premium would unlock; an offer whose only benefit is the discount can't be used yet.
  const isPremium = useIsPremium();
  const locked = offer.requires_premium && !isPremium;
  const memberCents = memberPriceCents(offer.price_cents, offer.discount_pct);
  // 0 is not a discount: "−0 %" was showing on a free-gift offer (client audit 2026-08-17).
  const hasDiscount = (offer.discount_pct ?? 0) > 0;
  const kicker = [
    vocab.label("offerType", offer.offer_type),
    offer.ends_at
      ? t("offer.until", { date: f.date(offer.ends_at) })
      : t("offer.noEndDate"),
  ].join(" · ");

  return (
    <Card className="overflow-hidden shadow-sm transition hover:shadow-md">
      <div className="relative h-40 w-full">
        {offer.cover_url ? (
          <img
            src={offer.cover_url}
            alt={offer.title}
            className="h-full w-full bg-gradient-to-br from-brand to-brand-strong object-cover"
            loading="lazy"
            width={640}
            height={320}
          />
        ) : (
          <div className="flex h-full w-full items-end bg-gradient-to-br from-brand to-brand-strong p-3">
            <span className="line-clamp-2 font-serif text-xl leading-tight text-background">
              {offer.title}
            </span>
          </div>
        )}
        {hasDiscount && (
          <span
            className={
              "absolute left-3 top-3 rounded-full px-2.5 py-1 text-[11px] font-bold " +
              (isPremium
                ? "bg-brand text-brand-foreground"
                : "bg-premium text-premium-foreground")
            }
          >
            {!isPremium && `${t("beta.premium.badge")} `}
            {offer.discount_pct === 100
              ? t("price.memberFree")
              : `−${offer.discount_pct}%`}
          </span>
        )}
        {offer.is_featured && (
          <span className="absolute right-3 top-3 rounded-full bg-background/90 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wide text-brand-ink">
            {t("offer.featured")}
          </span>
        )}
      </div>

      <div className="space-y-1.5 p-3">
        <p className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
          {kicker}
        </p>
        <span className="block font-serif text-xl leading-tight tracking-tight">
          {offer.title}
        </span>
        {/* What the service actually is. The card used to show a title and a price and nothing
            else, so nobody could tell what they were getting (client feedback 2026-08-17). */}
        {offer.description && (
          <p className="line-clamp-3 text-sm text-muted-foreground">
            {offer.description}
          </p>
        )}
        {/* Facial price struck against the member price — the same reading as an event card,
            and what the public embed shows to a non-member. */}
        {offer.price_cents != null && (
          <p className="flex flex-wrap items-baseline gap-x-1.5 text-sm">
            {memberCents != null && !isPremium ? (
              <>
                <strong className="font-serif text-lg">
                  {f.price(offer.price_cents)}
                </strong>
                <span className="text-xs font-semibold text-foreground">
                  ·{" "}
                  {t("beta.premium.price", {
                    price:
                      memberCents === 0
                        ? t("price.memberFree")
                        : f.price(memberCents),
                  })}
                </span>
              </>
            ) : memberCents != null ? (
              <>
                <s className="text-muted-foreground">
                  {f.price(offer.price_cents)}
                </s>
                <strong className="font-serif text-lg">
                  {memberCents === 0
                    ? t("price.memberFree")
                    : f.price(memberCents)}
                </strong>
              </>
            ) : (
              <strong className="font-serif text-lg">
                {/* An indicative range (ADR-102): « 40 € à 80 € ». */}
                {offer.price_max_cents
                  ? t("wizard.preview.range", {
                      min: f.price(offer.price_cents),
                      max: f.price(offer.price_max_cents),
                    })
                  : f.price(offer.price_cents)}
                {offer.payment_mode === "onsite" &&
                  ` ${t("wizard.preview.onsite")}`}
              </strong>
            )}
          </p>
        )}
        {offer.gift_text && (
          <p className="flex items-center gap-1.5 text-sm text-brand-ink">
            <Gift className="size-3.5 shrink-0" />
            {offer.gift_text}
          </p>
        )}
        {locked && (
          <p className="rounded-lg bg-premium/15 px-2 py-1 text-xs font-medium">
            {t("beta.premium.offerLocked")}
          </p>
        )}
        <PublisherBadge publisher={offer.publisher} />
      </div>

      <div className="flex items-center justify-between gap-2 border-t bg-secondary/30 px-3 py-2">
        <span className="text-xs text-muted-foreground">
          {used
            ? t("offer.usedTimes", { count: offer.my_times_used })
            : t("offer.neverUsed")}
        </span>
        {/* An affiliate offer is redeemed on the partner's own site, so the link is the action. */}
        {locked ? (
          <Button size="sm" variant="secondary" disabled>
            {t("beta.plans.soon")}
          </Button>
        ) : offer.affiliate_url ? (
          <Button size="sm" asChild>
            <a
              href={offer.affiliate_url}
              target="_blank"
              rel="noopener noreferrer nofollow"
            >
              {t("offer.goThere")} <ExternalLink className="ml-1.5 size-3.5" />
            </a>
          </Button>
        ) : (
          <Button
            size="sm"
            variant={used ? "secondary" : "default"}
            onClick={() => onUse(offer)}
          >
            {used ? t("offer.useAgain") : t("offer.use")}
          </Button>
        )}
      </div>
    </Card>
  );
}
