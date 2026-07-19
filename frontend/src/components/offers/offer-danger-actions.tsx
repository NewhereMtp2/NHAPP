import { RowActionsMenu, type RowAction } from "@/components/ui/row-actions-menu";
import { useDeleteOffer, useSetOfferStatus } from "@/lib/queries";

// Archive / delete an offer (ADR-073), grouped in a "⋯" row menu. Delete is hard and only works
// when the offer was never used (the API 409s otherwise); archive hides it but keeps the history.
export function OfferDangerActions({
  offerId,
  status,
}: {
  offerId: string;
  status: string;
}) {
  const setStatus = useSetOfferStatus();
  const del = useDeleteOffer();

  const actions: RowAction[] = [];
  if (status !== "archived") {
    actions.push({
      label: "Archiver",
      title: "Archiver cette offre ?",
      description:
        "Elle sera masquée des membres mais conservée (avec l'historique d'utilisation).",
      confirmLabel: "Archiver",
      successMessage: "Offre archivée.",
      onConfirm: () => setStatus.mutateAsync({ id: offerId, status: "archived" }),
    });
  }
  actions.push({
    label: "Supprimer",
    title: "Supprimer cette offre ?",
    description:
      "Suppression définitive, possible uniquement si l'offre n'a jamais été utilisée. Sinon, archive-la.",
    confirmLabel: "Supprimer",
    successMessage: "Offre supprimée.",
    destructive: true,
    onConfirm: () => del.mutateAsync(offerId),
  });

  return (
    <RowActionsMenu
      actions={actions}
      disabled={setStatus.isPending || del.isPending}
    />
  );
}
