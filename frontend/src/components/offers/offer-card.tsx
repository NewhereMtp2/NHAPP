import { ExternalLink, Gift } from "lucide-react";

import { PublisherBadge } from "@/components/publisher-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { OFFER_TYPE_LABELS } from "@/lib/constants";
import { formatPrice, memberPriceCents } from "@/lib/pricing";
import type { OfferSummary } from "@/lib/queries";

// Member-facing offer card. Photo-forward, editorial (Boulevard, ADR-063): cover + floating
// −X%/🎁 pills, mono type/validity kicker, serif title. `onUse` opens the redeem modal.
export function OfferCard({
  offer,
  onUse,
}: {
  offer: OfferSummary;
  onUse: (offer: OfferSummary) => void;
}) {
  const used = offer.my_times_used > 0;
  const memberCents = memberPriceCents(offer.price_cents, offer.discount_pct);
  const kicker = [
    OFFER_TYPE_LABELS[offer.offer_type] ?? offer.offer_type,
    offer.ends_at
      ? `jusqu'au ${new Date(offer.ends_at).toLocaleDateString()}`
      : "sans date de fin",
  ].join(" · ");

  return (
    <Card className="overflow-hidden shadow-sm transition hover:shadow-md">
      <div className="relative h-40 w-full">
        {offer.cover_url ? (
          <img
            src={offer.cover_url}
            alt=""
            className="h-full w-full object-cover"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full items-end bg-gradient-to-br from-brand to-brand-strong p-3">
            <span className="line-clamp-2 font-serif text-xl leading-tight text-background">
              {offer.title}
            </span>
          </div>
        )}
        {offer.discount_pct != null && (
          <span className="absolute left-3 top-3 rounded-full bg-brand px-2.5 py-1 font-mono text-[11px] font-semibold text-background">
            −{offer.discount_pct}%
          </span>
        )}
        {offer.is_featured && (
          <span className="absolute right-3 top-3 rounded-full bg-background/90 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wide text-brand-ink">
            À la une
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
        {/* Facial price struck against the member price — the same reading as an event card,
            and what the public embed shows to a non-member. */}
        {offer.price_cents != null && (
          <p className="flex flex-wrap items-baseline gap-x-1.5 text-sm">
            {memberCents != null ? (
              <>
                <s className="text-muted-foreground">
                  {formatPrice(offer.price_cents)}
                </s>
                <strong className="font-serif text-lg">
                  {formatPrice(memberCents)}
                </strong>
              </>
            ) : (
              <strong className="font-serif text-lg">
                {formatPrice(offer.price_cents)}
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
        <PublisherBadge publisher={offer.publisher} />
      </div>

      <div className="flex items-center justify-between gap-2 border-t bg-secondary/30 px-3 py-2">
        <span className="text-xs text-muted-foreground">
          {used ? `Utilisée ${offer.my_times_used} fois` : "Jamais utilisée"}
        </span>
        {/* An affiliate offer is redeemed on the partner's own site, so the link is the action. */}
        {offer.affiliate_url ? (
          <Button size="sm" asChild>
            <a
              href={offer.affiliate_url}
              target="_blank"
              rel="noopener noreferrer nofollow"
            >
              Y aller <ExternalLink className="ml-1.5 size-3.5" />
            </a>
          </Button>
        ) : (
          <Button
            size="sm"
            variant={used ? "secondary" : "default"}
            onClick={() => onUse(offer)}
          >
            {used ? "Réutiliser" : "En profiter"}
          </Button>
        )}
      </div>
    </Card>
  );
}
