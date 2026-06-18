import { useState } from "react";

import { EventRating } from "@/components/matching/event-rating";
import { MatchPanel } from "@/components/matching/match-panel";
import { Button } from "@/components/ui/button";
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
  const [msg, setMsg] = useState<string | null>(null);
  const busy = setMatchable.isPending || cancelReg.isPending;
  const error = cancelReg.error ?? setMatchable.error ?? null;

  function doCancel(occurrenceId: string, title: string) {
    setMsg(null);
    cancelReg.mutate(occurrenceId, {
      onSuccess: () => setMsg(`Inscription annulée : ${title}.`),
    });
  }

  return (
    <section className="space-y-2">
      <h2 className="font-semibold">Mes inscriptions</h2>
      {msg && <p className="rounded-md bg-secondary p-2 text-sm">{msg}</p>}
      {error && (
        <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {errorMessage(error)}
        </p>
      )}
      {(registrations.data ?? []).length === 0 && (
        <p className="text-sm text-muted-foreground">Aucune inscription.</p>
      )}
      {(registrations.data ?? []).map((r) => (
        <div key={r.occurrence_id} className="space-y-2 rounded-md border p-2">
          <div className="flex items-center justify-between gap-2">
            <div className="text-sm">
              <div className="flex items-center gap-1.5 font-medium">
                {r.event_title}
                {r.access === "paid" && (
                  <span className="rounded bg-secondary px-1.5 py-0.5 text-xs font-normal">
                    Payé
                  </span>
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
        </div>
      ))}
    </section>
  );
}
