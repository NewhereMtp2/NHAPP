import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { errorMessage } from "@/lib/errors";
import { useDeleteOffer, useSetOfferStatus } from "@/lib/queries";

// Archive / delete an offer (ADR-073). Delete is hard and only works when the offer was never
// used (the API 409s otherwise); archive hides it but keeps the redemption history. Both confirm.
export function OfferDangerActions({
  offerId,
  status,
}: {
  offerId: string;
  status: string;
}) {
  const setStatus = useSetOfferStatus();
  const del = useDeleteOffer();
  const busy = setStatus.isPending || del.isPending;

  return (
    <>
      {status !== "archived" && (
        <ConfirmDialog
          trigger={
            <Button size="sm" variant="ghost" disabled={busy}>
              Archiver
            </Button>
          }
          title="Archiver cette offre ?"
          description="Elle sera masquée des membres mais conservée (avec l'historique d'utilisation)."
          confirmLabel="Archiver"
          onConfirm={() =>
            setStatus
              .mutateAsync({ id: offerId, status: "archived" })
              .then(() => toast.success("Offre archivée."))
              .catch((e) => toast.error(errorMessage(e)))
          }
        />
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
          del
            .mutateAsync(offerId)
            .then(() => toast.success("Offre supprimée."))
            .catch((e) => toast.error(errorMessage(e)))
        }
      />
    </>
  );
}
