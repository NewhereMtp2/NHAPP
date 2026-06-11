import { Button } from "@/components/ui/button";
import { useRateEvent } from "@/lib/queries";

// Post-event 1-5 rating for an attended occurrence (ADR-027), shown under the registration.
export function EventRating({ occurrenceId }: { occurrenceId: string }) {
  const rate = useRateEvent(occurrenceId);
  const given = rate.isSuccess ? (rate.variables?.rating ?? null) : null;

  if (given) {
    return (
      <p className="text-xs text-muted-foreground">Noté {given}/5 · merci !</p>
    );
  }
  return (
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
      <span>Noter :</span>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <Button
            key={n}
            size="sm"
            variant="outline"
            disabled={rate.isPending}
            onClick={() => rate.mutate({ rating: n })}
          >
            {n}
          </Button>
        ))}
      </div>
    </div>
  );
}
