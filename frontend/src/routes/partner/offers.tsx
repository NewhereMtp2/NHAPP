import { Tag } from "lucide-react";
import { useOutletContext } from "react-router";

import { ImageUpload } from "@/components/images/image-upload";
import { OfferForm } from "@/components/offers/offer-form";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { OFFER_TYPE_LABELS } from "@/lib/constants";
import { errorMessage } from "@/lib/errors";
import {
  useCreateOffer,
  usePartnerOffers,
  useSetOfferStatus,
} from "@/lib/queries";
import type { PartnerOutletContext } from "@/routes/partner/layout";

export default function PartnerOffersRoute() {
  const { partner } = useOutletContext<PartnerOutletContext>();
  const offers = usePartnerOffers(true);
  const createOffer = useCreateOffer();
  const setStatus = useSetOfferStatus();
  const busy = createOffer.isPending || setStatus.isPending;
  const error =
    createOffer.error ?? setStatus.error ?? (offers.error as unknown) ?? null;

  return (
    <div className="space-y-3">
      {error && (
        <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {errorMessage(error)}
        </p>
      )}

      <div className="space-y-3 rounded-md border p-4">
        <h2 className="font-semibold">Créer une offre</h2>
        <OfferForm
          submitting={busy}
          onSubmit={(values, reset) =>
            createOffer.mutate(
              { partner_id: partner.id, ...values },
              { onSuccess: reset },
            )
          }
        />
      </div>

      <section className="space-y-2">
        <h2 className="font-semibold">Mes offres</h2>
        {(offers.data ?? []).length === 0 && (
          <EmptyState
            icon={Tag}
            title="Aucune offre"
            description="Créez votre première offre ci-dessus pour la proposer à vos clients."
          />
        )}
        {(offers.data ?? []).map((o) => (
          <div
            key={o.id}
            className="flex items-center justify-between gap-2 rounded-md border p-2"
          >
            <div className="text-sm">
              <div className="font-medium">
                {o.title}{" "}
                <span className="rounded bg-secondary px-1.5 py-0.5 text-xs">
                  {o.status}
                </span>
              </div>
              <div className="text-muted-foreground">
                {OFFER_TYPE_LABELS[o.offer_type] ?? o.offer_type}
                {` · ${o.redemption_count ?? 0} utilisation(s)`}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <ImageUpload entityType="offer" entityId={o.id} />
              {o.status === "published" ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    setStatus.mutate({ id: o.id, status: "archived" })
                  }
                >
                  Archiver
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    setStatus.mutate({ id: o.id, status: "published" })
                  }
                >
                  Publier
                </Button>
              )}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
