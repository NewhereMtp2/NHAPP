import { Tag } from "lucide-react";
import { useState } from "react";
import { useOutletContext } from "react-router";
import { toast } from "sonner";

import { ImageUpload } from "@/components/images/image-upload";
import { OfferForm } from "@/components/offers/offer-form";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { CONTENT_STATUS_LABELS, OFFER_TYPE_LABELS } from "@/lib/constants";
import { saveThenUploadCover } from "@/lib/cover-upload";
import { errorMessage } from "@/lib/errors";
import {
  useCreateOffer,
  useDeleteOffer,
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
  const deleteOffer = useDeleteOffer();
  const busy =
    createOffer.isPending ||
    setStatus.isPending ||
    uploadCover.isPending ||
    deleteOffer.isPending;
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
        <h2 className="font-semibold">Créer une offre</h2>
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
              savedMessage: "Offre créée.",
            });
          }}
        />
      </div>

      <section className="space-y-2">
        <h2 className="font-semibold">Mes offres</h2>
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
                ? "Aucune offre archivée"
                : "Aucune offre"
            }
            description="Créez votre première offre ci-dessus pour la proposer à vos clients."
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
              {/* A partner can't self-publish (ADR-072): "publishing" submits for review. */}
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
              ) : o.status === "pending_review" ? (
                <Button size="sm" variant="outline" disabled>
                  En attente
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
                  Soumettre à validation
                </Button>
              )}
              <ConfirmDialog
                trigger={
                  <Button size="sm" variant="ghost" disabled={busy}>
                    Supprimer
                  </Button>
                }
                title="Supprimer cette offre ?"
                description="Suppression définitive, possible uniquement si l'offre n'a jamais été utilisée. Sinon, archive-la."
                confirmLabel="Supprimer"
                destructive
                onConfirm={() =>
                  deleteOffer
                    .mutateAsync(o.id)
                    .then(() => toast.success("Offre supprimée."))
                    .catch((e) => toast.error(errorMessage(e)))
                }
              />
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
