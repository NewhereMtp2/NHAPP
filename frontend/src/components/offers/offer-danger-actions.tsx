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
      title: "Archiver ce Service & Produit ?",
      description:
        "Elle sera masquée des membres mais conservée (avec l'historique d'utilisation).",
      confirmLabel: "Archiver",
      successMessage: "Service & Produit archivé.",
      onConfirm: () => setStatus.mutateAsync({ id: offerId, status: "archived" }),
    });
  }
  actions.push({
    label: "Supprimer",
    title: "Supprimer ce Service & Produit ?",
    description:
      "Suppression définitive, possible uniquement s'il n'a jamais été utilisé. Sinon, archive-le.",
    confirmLabel: "Supprimer",
    successMessage: "Service & Produit supprimé.",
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
