import { Tag } from "lucide-react";
import { toast } from "sonner";

import { OfferCard } from "@/components/offers/offer-card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { errorMessage } from "@/lib/errors";
import { useOffers, useRedeemOffer } from "@/lib/queries";

// "Offres partenaires": redeemable partner offers (ADR-048).
export default function OffersRoute() {
  const offers = useOffers();
  const redeem = useRedeemOffer();
  const busy = redeem.isPending;
  const list = offers.data ?? [];

  function doRedeem(id: string, title: string) {
    redeem.mutate(id, {
      onSuccess: (res) =>
        toast.success(`Offre utilisée : ${title} (${res.times_used}×).`),
      onError: (e) => toast.error(errorMessage(e)),
    });
  }

  return (
    <section className="space-y-3">
      <h2 className="font-serif text-2xl">Offres partenaires</h2>
      {list.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Tag />
            </EmptyMedia>
            <EmptyTitle>Aucune offre pour le moment</EmptyTitle>
            <EmptyDescription>
              Les bons plans de nos partenaires locaux apparaîtront ici. Reviens
              bientôt !
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        list.map((o) => (
          <OfferCard key={o.id} offer={o} busy={busy} onRedeem={doRedeem} />
        ))
      )}
    </section>
  );
}
