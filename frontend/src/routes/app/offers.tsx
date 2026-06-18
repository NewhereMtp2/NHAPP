import { useState } from "react";

import { OfferCard } from "@/components/offers/offer-card";
import { errorMessage } from "@/lib/errors";
import { useOffers, useRedeemOffer } from "@/lib/queries";

// "Offres partenaires": redeemable partner offers (ADR-048).
export default function OffersRoute() {
  const offers = useOffers();
  const redeem = useRedeemOffer();
  const [msg, setMsg] = useState<string | null>(null);
  const busy = redeem.isPending;

  function doRedeem(id: string, title: string) {
    setMsg(null);
    redeem.mutate(id, {
      onSuccess: () => setMsg(`Offre utilisée : ${title}.`),
    });
  }

  return (
    <section className="space-y-2">
      <h2 className="font-semibold">Offres partenaires</h2>
      {msg && <p className="rounded-md bg-secondary p-2 text-sm">{msg}</p>}
      {redeem.error && (
        <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {errorMessage(redeem.error)}
        </p>
      )}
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
