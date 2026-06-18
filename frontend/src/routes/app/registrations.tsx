import { toast } from "sonner";

import { EventRating } from "@/components/matching/event-rating";
import { MatchPanel } from "@/components/matching/match-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { errorMessage } from "@/lib/errors";
import {
  useCancelRegistration,
  useMyRegistrations,
  useSetMatchable,
} from "@/lib/queries";

// "Mes inscriptions": upcoming/attended admissions, per-occurrence matching opt-in (ADR-024),
// post-event rating + match panel for attended occurrences.
export default function RegistrationsRoute() {
  const registrations = useMyRegistrations();
  const setMatchable = useSetMatchable();
  const cancelReg = useCancelRegistration();
  const busy = setMatchable.isPending || cancelReg.isPending;

  function doCancel(occurrenceId: string, title: string) {
    cancelReg.mutate(occurrenceId, {
      onSuccess: () => toast.success(`Inscription annulée : ${title}.`),
      onError: (e) => toast.error(errorMessage(e)),
    });
  }

  return (
    <section className="space-y-3">
      <h2 className="font-serif text-2xl">Mes inscriptions</h2>
      {(registrations.data ?? []).length === 0 && (
        <p className="text-sm text-muted-foreground">Aucune inscription.</p>
      )}
      {(registrations.data ?? []).map((r) => (
        <Card key={r.occurrence_id} className="space-y-2 p-3 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div className="text-sm">
              <div className="flex items-center gap-1.5 font-serif text-lg leading-tight">
                {r.event_title}
                {r.access === "paid" && (
                  <Badge variant="secondary" className="font-sans font-normal">
                    Payé
                  </Badge>
                )}
              </div>
              <div className="text-muted-foreground">
                {new Date(r.start_at).toLocaleString()}
                {r.attendance_status === "attended" ? " · présent ✓" : ""}
              </div>
              <label className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={r.is_matchable}
                  disabled={busy}
                  onChange={(e) =>
                    setMatchable.mutate({
                      occurrenceId: r.occurrence_id,
                      optIn: e.target.checked,
                    })
                  }
                />
                Visible pour les rencontres
              </label>
            </div>
            {/* Paid admissions are refunded via the organizer (occurrence cancel), not self-cancelled. */}
            {r.access === "free" && (
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => doCancel(r.occurrence_id, r.event_title)}
              >
                Annuler
              </Button>
            )}
          </div>
          {r.attendance_status === "attended" && (
            <>
              <EventRating occurrenceId={r.occurrence_id} />
              <MatchPanel occurrenceId={r.occurrence_id} />
            </>
          )}
        </Card>
      ))}
    </section>
  );
}
