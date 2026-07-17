import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage } from "@/lib/errors";

// Approve / reject buttons for a partner event or offer awaiting review (ADR-072). Reject opens a
// dialog for the mandatory reason (shown to the partner). `moderate` runs the decision mutation.
export function ModerationActions({
  moderate,
  pending,
}: {
  moderate: (
    decision: "approve" | "reject",
    reason?: string,
  ) => Promise<unknown>;
  pending: boolean;
}) {
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState("");

  return (
    <div className="flex items-center gap-2">
      <Button
        size="sm"
        disabled={pending}
        onClick={() =>
          moderate("approve")
            .then(() => toast.success("Contenu validé."))
            .catch((e) => toast.error(errorMessage(e)))
        }
      >
        Accepter
      </Button>
      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogTrigger asChild>
          <Button size="sm" variant="destructive" disabled={pending}>
            Refuser
          </Button>
        </DialogTrigger>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Refuser ce contenu</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Le motif sera envoyé au partenaire pour qu'il puisse corriger.
          </p>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Motif du refus…"
            rows={3}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectOpen(false)}>
              Annuler
            </Button>
            <Button
              variant="destructive"
              disabled={pending || !reason.trim()}
              onClick={() =>
                moderate("reject", reason.trim())
                  .then(() => {
                    toast.success("Contenu refusé.");
                    setRejectOpen(false);
                    setReason("");
                  })
                  .catch((e) => toast.error(errorMessage(e)))
              }
            >
              Refuser
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
