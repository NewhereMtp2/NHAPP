import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/errors";
import { useAdminScrapedEvents, useReviewScrapedEvent } from "@/lib/queries";

// Moderation queue for scraped/ingested events (ADR-036): approve or reject candidates.
export default function AdminScrapingRoute() {
  const queue = useAdminScrapedEvents();
  const review = useReviewScrapedEvent();
  const busy = review.isPending;
  const error = (queue.error as unknown) ?? review.error ?? null;

  return (
    <section className="space-y-2">
      <h2 className="font-semibold">
        File de modération — événements scrappés
      </h2>
      {error && (
        <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {errorMessage(error)}
        </p>
      )}
      {(queue.data ?? []).length === 0 ? (
        <p className="text-sm text-muted-foreground">File vide.</p>
      ) : (
        (queue.data ?? []).map((s) => (
          <div
            key={s.id}
            className="flex items-center justify-between gap-2 rounded-md border p-2"
          >
            <div className="text-sm">
              <div className="font-medium">{s.raw_title}</div>
              <div className="text-muted-foreground">
                {s.review_status}
                {s.duplicate_status !== "unique"
                  ? ` · ${s.duplicate_status}`
                  : ""}
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                disabled={busy}
                onClick={() => review.mutate({ id: s.id, action: "approve" })}
              >
                Approuver
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => review.mutate({ id: s.id, action: "reject" })}
              >
                Rejeter
              </Button>
            </div>
          </div>
        ))
      )}
      <Button size="sm" variant="ghost" onClick={() => void queue.refetch()}>
        Recharger
      </Button>
    </section>
  );
}
