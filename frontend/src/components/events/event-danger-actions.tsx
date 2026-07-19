import { RowActionsMenu } from "@/components/ui/row-actions-menu";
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
  const archive = useArchiveEvent();
  const del = useDeleteEvent();

  return (
    <RowActionsMenu
      disabled={archive.isPending || del.isPending}
      actions={[
        {
          label: "Archiver",
          title: "Archiver cet événement ?",
          description:
            "Il sera masqué des membres mais conservé. S'il est payant, toutes ses dates sont annulées et les inscrits payants seront remboursés (ils reçoivent un e-mail).",
          confirmLabel: "Archiver",
          successMessage: "Événement archivé.",
          onConfirm: () => archive.mutateAsync(eventId),
        },
        {
          label: "Supprimer",
          title: "Supprimer cet événement ?",
          description:
            "Suppression définitive, possible uniquement si personne ne s'est inscrit. Sinon, archive-le à la place.",
          confirmLabel: "Supprimer",
          successMessage: "Événement supprimé.",
          destructive: true,
          onConfirm: () => del.mutateAsync(eventId).then(() => onDeleted?.()),
        },
      ]}
    />
  );
}
