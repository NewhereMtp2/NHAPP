import { RowActionsMenu, type RowAction } from "@/components/ui/row-actions-menu";
import { useTranslation } from "@/i18n";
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
  const { t } = useTranslation();
  const setStatus = useSetOfferStatus();
  const del = useDeleteOffer();

  const actions: RowAction[] = [];
  if (status !== "archived") {
    actions.push({
      label: t("action.archive"),
      title: t("offer.archive.title"),
      description: t("offer.archive.detail"),
      confirmLabel: t("action.archive"),
      successMessage: t("offer.archived.toast"),
      onConfirm: () => setStatus.mutateAsync({ id: offerId, status: "archived" }),
    });
  }
  actions.push({
    label: t("action.delete"),
    title: t("offer.delete.title"),
    description: t("offer.delete.detail"),
    confirmLabel: t("action.delete"),
    successMessage: t("offer.deleted.toast"),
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
