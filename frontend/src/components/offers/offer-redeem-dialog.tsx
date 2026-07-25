import { Check, Gift, Percent } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { errorMessage } from "@/lib/errors";
import { type OfferSummary, useMe, useRedeemOffer } from "@/lib/queries";

// Redeem modal shown to the merchant when a member uses a local promo (offer.md): summary of the
// offer + applied benefit, current use count, who may use it, and the "J'ai utilisé" action.
export function OfferRedeemDialog({
  offer,
  onClose,
}: {
  offer: OfferSummary | null;
  onClose: () => void;
}) {
  const me = useMe();
  const redeem = useRedeemOffer();
  // Show the server-authoritative count from the last redeem so the badge updates instantly, before
  // the invalidated offers query refetches — both converge to the same value, so no double count.
  const [lastUsed, setLastUsed] = useState<number | null>(null);

  // Forget the last-redeem count whenever a different offer opens.
  const offerId = offer?.id ?? null;
  const [seenId, setSeenId] = useState<string | null>(null);
  if (offerId !== seenId) {
    setSeenId(offerId);
    setLastUsed(null);
  }

  if (!offer) return null;
  const total = Math.max(offer.my_times_used, lastUsed ?? 0);
  const name = me.data?.display_name ?? "—";

  function use() {
    if (!offer) return;
    redeem.mutate(offer.id, {
      onSuccess: (res) => {
        setLastUsed(res.times_used);
        toast.success(`Service & Produit utilisé (${res.times_used}×).`);
      },
      onError: (e) => toast.error(errorMessage(e)),
    });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl">{offer.title}</DialogTitle>
          <DialogDescription>
            Montrez cet écran au commerçant pour valider votre avantage.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {offer.discount_pct != null && (
            <p className="flex items-center gap-2 text-sm">
              <Percent className="size-4 text-brand-ink" />
              <span>
                Réduction appliquée :{" "}
                <strong className="text-brand-ink">−{offer.discount_pct}%</strong>
              </span>
            </p>
          )}
          {offer.gift_text && (
            <p className="flex items-center gap-2 text-sm">
              <Gift className="size-4 text-brand-ink" />
              <span>
                Cadeau offert : <strong>{offer.gift_text}</strong>
              </span>
            </p>
          )}
          {offer.discount_pct == null && !offer.gift_text && (
            <p className="text-sm text-muted-foreground">
              Présentez ce Service & Produit au commerçant.
            </p>
          )}

          <Separator />

          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Utilisée</span>
            <Badge variant="secondary">{total} fois</Badge>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Peut être utilisée par</span>
            <span className="font-medium">{name}</span>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Fermer
          </Button>
          <Button disabled={redeem.isPending} onClick={use}>
            <Check className="mr-1.5 size-4" /> J'ai utilisé
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
