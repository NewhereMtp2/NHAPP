import { RowActionsMenu } from "@/components/ui/row-actions-menu";
import { useTranslation } from "@/i18n";
import { useArchiveEvent, useDeleteEvent } from "@/lib/queries";

// Archive / delete an event (ADR-073), grouped in a "⋯" row menu. Delete is hard and only works
// when nobody registered (the API 409s otherwise); archive hides it and refunds paid holders.
export function EventDangerActions({
  eventId,
  onDeleted,
}: {
  eventId: string;
  onDeleted?: () => void;
}) {
  const { t } = useTranslation();
  const archive = useArchiveEvent();
  const del = useDeleteEvent();

  return (
    <RowActionsMenu
      disabled={archive.isPending || del.isPending}
      actions={[
        {
          label: t("action.archive"),
          title: t("event.archive.title"),
          description: t("event.archive.detail"),
          confirmLabel: t("action.archive"),
          successMessage: t("event.archived.toast"),
          onConfirm: () => archive.mutateAsync(eventId),
        },
        {
          label: t("action.delete"),
          title: t("event.delete.title"),
          description: t("event.delete.detail"),
          confirmLabel: t("action.delete"),
          successMessage: t("event.deleted.toast"),
          destructive: true,
          onConfirm: () => del.mutateAsync(eventId).then(() => onDeleted?.()),
        },
      ]}
    />
  );
}
