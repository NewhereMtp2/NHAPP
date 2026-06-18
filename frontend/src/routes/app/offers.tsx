import { toast } from "sonner";

import { OfferCard } from "@/components/offers/offer-card";
import { errorMessage } from "@/lib/errors";
import { useOffers, useRedeemOffer } from "@/lib/queries";

// "Offres partenaires": redeemable partner offers (ADR-048).
export default function OffersRoute() {
  const offers = useOffers();
  const redeem = useRedeemOffer();
  const busy = redeem.isPending;

  function doRedeem(id: string, title: string) {
    redeem.mutate(id, {
      onSuccess: () => toast.success(`Offre utilisée : ${title}.`),
      onError: (e) => toast.error(errorMessage(e)),
    });
  }

  return (
    <section className="space-y-3">
      <h2 className="font-serif text-2xl">Offres partenaires</h2>
      {(offers.data ?? []).length === 0 && (
        <p className="text-sm text-muted-foreground">
          Aucune offre pour le moment.
        </p>
      )}
      {(offers.data ?? []).map((o) => (
        <OfferCard key={o.id} offer={o} busy={busy} onRedeem={doRedeem} />
      ))}
    </section>
  );
}
