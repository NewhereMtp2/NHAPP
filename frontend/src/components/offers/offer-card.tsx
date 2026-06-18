import { PublisherBadge } from "@/components/publisher-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { OFFER_TYPE_LABELS } from "@/lib/constants";
import type { OfferSummary } from "@/lib/queries";

// Member-facing offer row (browse + mark as used), used on the offers screen.
export function OfferCard({
  offer,
  busy,
  onRedeem,
}: {
  offer: OfferSummary;
  busy: boolean;
  onRedeem: (id: string, title: string) => void;
}) {
  return (
    <Card className="flex items-center justify-between gap-3 p-3 shadow-sm">
      <div className="flex items-center gap-3 text-sm">
        {offer.cover_url && (
          <img
            src={offer.cover_url}
            alt=""
            className="size-12 shrink-0 rounded-md object-cover"
            loading="lazy"
          />
        )}
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-serif text-lg leading-tight">
              {offer.title}
            </span>
            {offer.discount_pct != null && (
              <Badge className="border-transparent bg-brand/15 text-brand-ink">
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
            <div className="text-brand-ink">🎁 {offer.gift_text}</div>
          )}
          <div className="text-muted-foreground">
            {OFFER_TYPE_LABELS[offer.offer_type] ?? offer.offer_type}
            {offer.ends_at
              ? ` · jusqu'au ${new Date(offer.ends_at).toLocaleDateString()}`
              : " · sans date de fin"}
          </div>
          <PublisherBadge publisher={offer.publisher} />
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <Button
          size="sm"
          variant={offer.my_times_used > 0 ? "secondary" : "outline"}
          disabled={busy}
          onClick={() => onRedeem(offer.id, offer.title)}
        >
          {offer.my_times_used > 0 ? "Réutiliser" : "J'ai utilisé l'offre"}
        </Button>
        {offer.my_times_used > 0 && (
          <span className="text-xs text-muted-foreground">
            Utilisée {offer.my_times_used} fois
          </span>
        )}
      </div>
    </Card>
  );
}
