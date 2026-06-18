import { ShieldCheck } from "lucide-react";

import { EmptyState } from "@/components/ui/empty-state";
import { errorMessage } from "@/lib/errors";
import { useAdminReports } from "@/lib/queries";

// User moderation: block/report signals surfaced for staff review (ADR-024/050).
export default function AdminModerationRoute() {
  const reports = useAdminReports();

  return (
    <section className="space-y-2">
      <h2 className="font-semibold">Modération — signalements</h2>
      {reports.error && (
        <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {errorMessage(reports.error as unknown)}
        </p>
      )}
      {(reports.data ?? []).length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="Aucun signalement"
          description="Rien à modérer pour le moment — les signalements de membres apparaîtront ici."
        />
      ) : (
        (reports.data ?? []).map((r) => (
          <div key={r.id} className="rounded-md border p-2 text-sm">
            <div className="font-medium">
              {r.reported_email}{" "}
              <span className="rounded bg-secondary px-1.5 py-0.5 text-xs">
                {r.reason}
              </span>
            </div>
            <div className="text-muted-foreground">
              signalé par {r.reporter_email}
              {r.details ? ` · ${r.details}` : ""}
            </div>
          </div>
        ))
      )}
    </section>
  );
}
