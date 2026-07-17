import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { errorMessage } from "@/lib/errors";
import { useArchiveEvent, useDeleteEvent } from "@/lib/queries";

// Archive / delete an event (ADR-073). Delete is hard and only works when nobody registered
// (the API returns 409 otherwise); archive hides it and refunds paid holders. Both confirm first.
export function EventDangerActions({
  eventId,
  onDeleted,
}: {
  eventId: string;
  onDeleted?: () => void;
}) {
  const archive = useArchiveEvent();
  const del = useDeleteEvent();
  const busy = archive.isPending || del.isPending;

  return (
    <>
      <ConfirmDialog
        trigger={
          <Button size="sm" variant="ghost" disabled={busy}>
            Archiver
          </Button>
        }
        title="Archiver cet événement ?"
        description="Il sera masqué des membres mais conservé. S'il est payant, toutes ses dates sont annulées et les inscrits payants seront remboursés (ils reçoivent un e-mail)."
        confirmLabel="Archiver"
        onConfirm={() =>
          archive
            .mutateAsync(eventId)
            .then(() => toast.success("Événement archivé."))
            .catch((e) => toast.error(errorMessage(e)))
        }
      />
      <ConfirmDialog
        trigger={
          <Button size="sm" variant="ghost" disabled={busy}>
            Supprimer
          </Button>
        }
        title="Supprimer cet événement ?"
        description="Suppression définitive, possible uniquement si personne ne s'est inscrit. Sinon, archive-le à la place."
        confirmLabel="Supprimer"
        destructive
        onConfirm={() =>
          del
            .mutateAsync(eventId)
            .then(() => {
              toast.success("Événement supprimé.");
              onDeleted?.();
            })
            .catch((e) => toast.error(errorMessage(e)))
        }
      />
    </>
  );
}
