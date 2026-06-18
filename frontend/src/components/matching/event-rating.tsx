import { StarRating } from "@/components/ui/star-rating";
import { useRateEvent } from "@/lib/queries";

// Post-event 1-5 rating for an attended occurrence (ADR-027), shown under the registration.
export function EventRating({ occurrenceId }: { occurrenceId: string }) {
  const rate = useRateEvent(occurrenceId);
  const given = rate.isSuccess ? (rate.variables?.rating ?? null) : null;

  if (given) {
    return (
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <StarRating value={given} size={16} />
        <span>merci !</span>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
      <span>Noter :</span>
      <StarRating
        value={0}
        size={20}
        disabled={rate.isPending}
        onChange={(rating) => rate.mutate({ rating })}
      />
    </div>
  );
}
