import { Ticket } from "lucide-react";
import { useState } from "react";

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
import { useTranslation } from "@/i18n";
import { memberPriceCents } from "@/lib/pricing";
import { useFormat } from "@/lib/use-format";

export interface TicketTarget {
  title: string;
  /** Facial price in cents; the member discount is applied on top for display. */
  priceCents?: number | null;
  memberDiscountPct?: number | null;
  currency?: string | null;
}

/**
 * The step between "buy" and Stripe.
 *
 * Buying used to be a single click straight to checkout, so a member holding a promo code had
 * nowhere to type it — the API accepted one all along (ADR-025), the UI just never asked
 * (client feedback 2026-08-17, ADR-085). The dialog also recaps what is being bought and at what
 * price, which one-click never did.
 */
export function TicketCheckoutDialog({
  target,
  pending,
  onClose,
  onConfirm,
}: {
  target: TicketTarget | null;
  pending: boolean;
  onClose: () => void;
  onConfirm: (promoCode: string | null) => void;
}) {
  const { t } = useTranslation();
  const f = useFormat();
  const [code, setCode] = useState("");

  if (!target) return null;
  const memberCents = memberPriceCents(
    target.priceCents,
    target.memberDiscountPct,
  );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl">
            {target.title}
          </DialogTitle>
          <DialogDescription>{t("checkout.dialog.detail")}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-baseline gap-2">
          {memberCents != null ? (
            <>
              <span className="font-mono text-sm text-muted-foreground line-through">
                {f.price(target.priceCents, target.currency)}
              </span>
              <span className="font-serif text-2xl">
                {memberCents === 0
                  ? t("price.memberFree")
                  : f.price(memberCents, target.currency)}
              </span>
            </>
          ) : (
            <span className="font-serif text-2xl">
              {f.price(target.priceCents, target.currency)}
            </span>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="promo-code">{t("checkout.promoLabel")}</Label>
          <Input
            id="promo-code"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder={t("checkout.promoPlaceholder")}
            className="uppercase"
          />
          <p className="text-xs text-muted-foreground">
            {t("checkout.promoHint")}
          </p>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            {t("action.cancel")}
          </Button>
          <Button
            disabled={pending}
            onClick={() => onConfirm(code.trim() || null)}
          >
            <Ticket className="mr-1.5 size-4" />
            {t("event.card.buy")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
