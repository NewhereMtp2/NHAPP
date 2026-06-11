import { PublisherBadge } from "@/components/publisher-badge";
import { Button } from "@/components/ui/button";
import { OFFER_TYPE_LABELS } from "@/lib/constants";
import type { OfferSummary } from "@/lib/queries";

// Member-facing offer row (browse + mark as used), used on the /app dashboard.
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
    <div className="flex items-center justify-between gap-2 rounded-md border p-2">
      <div className="flex items-center gap-2 text-sm">
        {offer.cover_url && (
          <img
            src={offer.cover_url}
            alt=""
            className="h-12 w-12 shrink-0 rounded-md object-cover"
            loading="lazy"
          />
        )}
        <div>
          <div className="flex items-center gap-1.5 font-medium">
            {offer.title}
            {offer.is_featured && (
              <span className="rounded bg-primary/10 px-1.5 py-0.5 text-xs font-normal text-primary">
                À la une
              </span>
            )}
          </div>
          <div className="text-muted-foreground">
            {OFFER_TYPE_LABELS[offer.offer_type] ?? offer.offer_type}
            {offer.ends_at
              ? ` · jusqu'au ${new Date(offer.ends_at).toLocaleDateString()}`
              : ""}
          </div>
          <PublisherBadge publisher={offer.publisher} />
        </div>
      </div>
      {offer.redeemed_by_me ? (
        <Button size="sm" variant="secondary" disabled>
          Utilisée ✓
        </Button>
      ) : (
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => onRedeem(offer.id, offer.title)}
        >
          Marquer utilisée
        </Button>
      )}
    </div>
  );
}
