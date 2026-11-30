import { RowActionsMenu } from "@/components/ui/row-actions-menu";
import { useTranslation } from "@/i18n";
import {
  useArchiveEvent,
  useDeleteEvent,
  useDuplicateEvent,
} from "@/lib/queries";

// Duplicate / archive / delete an event (ADR-073, ADR-086), grouped in a "⋯" row menu. Delete is
// hard and only works when nobody registered (the API 409s otherwise); archive hides it and
// refunds paid holders; duplicate creates a draft copy.
export function EventDangerActions({
  eventId,
  title,
  onDeleted,
}: {
  eventId: string;
  title?: string;
  onDeleted?: () => void;
}) {
  const { t } = useTranslation();
  const archive = useArchiveEvent();
  const del = useDeleteEvent();
  const duplicate = useDuplicateEvent();

  return (
    <RowActionsMenu
      disabled={archive.isPending || del.isPending || duplicate.isPending}
      actions={[
        {
          label: t("action.duplicate"),
          title: t("content.duplicate.title"),
          description: t("content.duplicate.detail"),
          confirmLabel: t("action.duplicate"),
          successMessage: t("content.duplicated.toast"),
          onConfirm: () =>
            duplicate.mutateAsync({
              id: eventId,
              title: title ? t("content.copyOf", { title }) : undefined,
            }),
        },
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
