import { useState } from "react";
import { toast } from "sonner";

import {
  type TicketTarget,
  TicketCheckoutDialog,
} from "@/components/events/ticket-checkout-dialog";
import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import { type EventSummary, useBuyTicket, useIsPremium } from "@/lib/queries";

/**
 * Buying a ticket from a card, with the promo-code step (ADR-085).
 *
 * Three surfaces list event cards (Discover, the finder, a publisher's page) and all three used
 * to fire the purchase straight from the button. Rather than repeat the dialog state in each,
 * this hook owns it and hands back the trigger plus the element to render.
 */
export function useTicketPurchase() {
  const { t } = useTranslation();
  const buyTicket = useBuyTicket();
  const isPremium = useIsPremium();
  const [target, setTarget] = useState<(TicketTarget & { slug: string }) | null>(
    null,
  );

  function start(event: EventSummary) {
    setTarget({
      slug: event.slug,
      title: event.title,
      priceCents: event.price_cents,
      // The member discount is only charged to Premium members (ADR-090).
      memberDiscountPct: isPremium ? event.member_discount_pct : null,
      currency: "eur",
    });
  }

  const dialog = (
    <TicketCheckoutDialog
      target={target}
      pending={buyTicket.isPending}
      onClose={() => setTarget(null)}
      onConfirm={(promoCode) => {
        if (!target) return;
        buyTicket.mutate(
          { slug: target.slug, promoCode },
          {
            onSuccess: () => {
              toast.success(t("event.toast.bought", { title: target.title }));
              setTarget(null);
            },
            onError: (e) => toast.error(errorMessage(e)),
          },
        );
      }}
    />
  );

  return { start, dialog, pending: buyTicket.isPending };
}
