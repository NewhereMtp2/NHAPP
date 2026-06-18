import { Gift, ImageIcon, Tag } from "lucide-react";

import { PublisherBadge } from "@/components/publisher-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { OFFER_TYPE_LABELS } from "@/lib/constants";
import type { OfferSummary } from "@/lib/queries";

// Member-facing offer card (browse + use), used on the offers screen. `onUse` opens the redeem
// modal (offer.md); the card itself never redeems directly.
export function OfferCard({
  offer,
  onUse,
}: {
  offer: OfferSummary;
  onUse: (offer: OfferSummary) => void;
}) {
  const used = offer.my_times_used > 0;
  return (
    <Card className="overflow-hidden shadow-sm transition hover:shadow-md">
      <div className="flex gap-3 p-3">
        <div className="size-20 shrink-0 overflow-hidden rounded-lg border bg-secondary">
          {offer.cover_url ? (
            <img
              src={offer.cover_url}
              alt=""
              className="h-full w-full object-cover"
              loading="lazy"
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-muted-foreground">
              <ImageIcon className="size-6" />
            </span>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="truncate font-serif text-lg leading-tight">
              {offer.title}
            </span>
            {offer.discount_pct != null && (
              <Badge className="border-transparent bg-brand text-background">
                −{offer.discount_pct}%
              </Badge>
            )}
            {offer.is_featured && (
              <Badge className="border-transparent bg-brand/15 text-brand-ink">
                À la une
              </Badge>
            )}
          </div>

          {offer.gift_text && (
            <p className="flex items-center gap-1.5 text-sm text-brand-ink">
              <Gift className="size-3.5 shrink-0" />
              {offer.gift_text}
            </p>
          )}

          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Tag className="size-3.5 shrink-0" />
            {OFFER_TYPE_LABELS[offer.offer_type] ?? offer.offer_type}
            {offer.ends_at
              ? ` · jusqu'au ${new Date(offer.ends_at).toLocaleDateString()}`
              : " · sans date de fin"}
          </p>
          <PublisherBadge publisher={offer.publisher} />
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t bg-secondary/30 px-3 py-2">
        <span className="text-xs text-muted-foreground">
          {used ? `Utilisée ${offer.my_times_used} fois` : "Jamais utilisée"}
        </span>
        <Button
          size="sm"
          variant={used ? "secondary" : "default"}
          onClick={() => onUse(offer)}
        >
          {used ? "Réutiliser" : "Utiliser l'offre"}
        </Button>
      </div>
    </Card>
  );
}
