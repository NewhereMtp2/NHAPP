import { Tag } from "lucide-react";
import { useState } from "react";
import { useOutletContext } from "react-router";

import { ImageUpload } from "@/components/images/image-upload";
import { OfferDangerActions } from "@/components/offers/offer-danger-actions";
import { OfferForm } from "@/components/offers/offer-form";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { CONTENT_STATUS_LABELS, OFFER_TYPE_LABELS } from "@/lib/constants";
import { saveThenUploadCover } from "@/lib/cover-upload";
import { errorMessage } from "@/lib/errors";
import {
  useCreateOffer,
  usePartnerOffers,
  useSetOfferStatus,
  useUploadImage,
} from "@/lib/queries";
import type { PartnerOutletContext } from "@/routes/partner/layout";

const STATUS_TABS: { value: "active" | "archived"; label: string }[] = [
  { value: "active", label: "En cours" },
  { value: "archived", label: "Archivées" },
];

export default function PartnerOffersRoute() {
  const { partner } = useOutletContext<PartnerOutletContext>();
  const [statusTab, setStatusTab] = useState<"active" | "archived">("active");
  const offers = usePartnerOffers(true);
  const createOffer = useCreateOffer();
  const setStatus = useSetOfferStatus();
  const uploadCover = useUploadImage();
  const busy =
    createOffer.isPending || setStatus.isPending || uploadCover.isPending;
  // Create failures are toasted by `saveThenUploadCover`; this banner covers the rest.
  const error = setStatus.error ?? (offers.error as unknown) ?? null;
  const shownOffers = (offers.data ?? []).filter((o) =>
    statusTab === "archived"
      ? o.status === "archived"
      : o.status !== "archived",
  );

  return (
    <div className="space-y-3">
      {error && (
        <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {errorMessage(error)}
        </p>
      )}

      <div className="space-y-3 rounded-md border p-4">
        <h2 className="font-semibold">Créer un Service & Produit</h2>
        <OfferForm
          withCover
          submitting={busy}
          onSubmit={(values, reset) => {
            // `coverFile` is a File: it must not reach the JSON body (it serializes to {}).
            const { coverFile, ...body } = values;
            return saveThenUploadCover({
              save: () =>
                createOffer.mutateAsync({
                  partner_id: partner.id,
                  ...body,
                }) as Promise<{ id: string }>,
              coverFile,
              upload: (entityId, file) =>
                uploadCover.mutateAsync({
                  entityType: "offer",
                  entityId,
                  file,
                  isCover: true,
                }),
              onSaved: reset,
              savedMessage: "Service & Produit créé.",
            });
          }}
        />
      </div>

      <section className="space-y-2">
        <h2 className="font-semibold">Mes Services & Produits</h2>
        <div className="flex gap-1">
          {STATUS_TABS.map((t) => (
            <Button
              key={t.value}
              size="sm"
              variant={statusTab === t.value ? "secondary" : "ghost"}
              onClick={() => setStatusTab(t.value)}
            >
              {t.label}
            </Button>
          ))}
        </div>
        {shownOffers.length === 0 && (
          <EmptyState
            icon={Tag}
            title={
              statusTab === "archived"
                ? "Aucun Service & Produit archivé"
                : "Aucun Service & Produit"
            }
            description="Créez votre premier Service & Produit ci-dessus pour le proposer à vos clients."
          />
        )}
        {shownOffers.map((o) => (
          <div
            key={o.id}
            className="flex items-center justify-between gap-2 rounded-md border p-2"
          >
            <div className="text-sm">
              <div className="font-medium">
                {o.title}{" "}
                <span className="rounded bg-secondary px-1.5 py-0.5 text-xs">
                  {CONTENT_STATUS_LABELS[o.status] ?? o.status}
                </span>
              </div>
              <div className="text-muted-foreground">
                {OFFER_TYPE_LABELS[o.offer_type] ?? o.offer_type}
                {` · ${o.redemption_count ?? 0} utilisation(s)`}
              </div>
              {o.status === "rejected" && o.moderation_note && (
                <p className="mt-1 text-xs text-destructive">
                  Refusé : {o.moderation_note}
                </p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <ImageUpload entityType="offer" entityId={o.id} />
              {/* A partner can't self-publish (ADR-072): "publishing" submits for review.
                  Archive/delete live in the ⋯ menu (OfferDangerActions). */}
              {o.status === "pending_review" ? (
                <Button size="sm" variant="outline" disabled>
                  En attente
                </Button>
              ) : o.status === "published" || o.status === "archived" ? null : (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    setStatus.mutate({ id: o.id, status: "published" })
                  }
                >
                  Soumettre à validation
                </Button>
              )}
              <OfferDangerActions offerId={o.id} status={o.status} />
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
