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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { useTranslation } from "@/i18n";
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
  const { t } = useTranslation();
  const me = useMe();
  const redeem = useRedeemOffer();
  // Show the server-authoritative count from the last redeem so the badge updates instantly, before
  // the invalidated offers query refetches — both converge to the same value, so no double count.
  const [lastUsed, setLastUsed] = useState<number | null>(null);
  // A partner may hand out a limited coupon for this very offer (ADR-085); typing it here is the
  // only way to consume it, so the field is always available rather than gated on knowing one exists.
  const [promoCode, setPromoCode] = useState("");

  // Forget the last-redeem count whenever a different offer opens.
  const offerId = offer?.id ?? null;
  const [seenId, setSeenId] = useState<string | null>(null);
  if (offerId !== seenId) {
    setSeenId(offerId);
    setLastUsed(null);
    setPromoCode("");
  }

  if (!offer) return null;
  const total = Math.max(offer.my_times_used, lastUsed ?? 0);
  const name = me.data?.display_name ?? "—";

  function use() {
    if (!offer) return;
    redeem.mutate(
      { offerId: offer.id, promoCode: promoCode.trim() || null },
      {
        onSuccess: (res) => {
          setLastUsed(res.times_used);
          toast.success(t("offer.redeem.toast", { count: res.times_used }));
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    );
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl">
            {offer.title}
          </DialogTitle>
          <DialogDescription>
            {t("offer.redeem.instructions")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {offer.description && (
            <p className="text-sm text-muted-foreground">{offer.description}</p>
          )}
          {(offer.discount_pct ?? 0) > 0 && (
            <p className="flex items-center gap-2 text-sm">
              <Percent className="size-4 text-brand-ink" />
              <span>
                {t("offer.redeem.discount")} :{" "}
                <strong className="text-brand-ink">
                  −{offer.discount_pct}%
                </strong>
              </span>
            </p>
          )}
          {offer.gift_text && (
            <p className="flex items-center gap-2 text-sm">
              <Gift className="size-4 text-brand-ink" />
              <span>
                {t("offer.redeem.gift")} : <strong>{offer.gift_text}</strong>
              </span>
            </p>
          )}
          {!(offer.discount_pct ?? 0) && !offer.gift_text && (
            <p className="text-sm text-muted-foreground">
              {t("offer.redeem.plain")}
            </p>
          )}

          {offer.publisher.terms && (
            <p className="whitespace-pre-line rounded-md bg-secondary/50 p-2 text-xs text-muted-foreground">
              <span className="font-medium">
                {t("publisher.terms", { name: offer.publisher.name })}
              </span>
              <br />
              {offer.publisher.terms}
            </p>
          )}

          <Separator />

          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">
              {t("offer.redeem.usedLabel")}
            </span>
            <Badge variant="secondary">
              {t("offer.redeem.timesBadge", { count: total })}
            </Badge>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">
              {t("offer.redeem.usableBy")}
            </span>
            <span className="font-medium">{name}</span>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="offer-promo">{t("offer.redeem.promoLabel")}</Label>
            <Input
              id="offer-promo"
              value={promoCode}
              onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
              placeholder={t("checkout.promoPlaceholder")}
              className="uppercase"
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("action.close")}
          </Button>
          <Button disabled={redeem.isPending} onClick={use}>
            <Check className="mr-1.5 size-4" /> {t("offer.redeem.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
