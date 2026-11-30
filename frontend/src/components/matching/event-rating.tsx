import { StarRating } from "@/components/ui/star-rating";
import { useRateEvent } from "@/lib/queries";

// Post-event 1-5 rating for an attended occurrence (ADR-027), shown under the registration.
// `value` is the rating already stored on the participant row: the rating is persistent, so the
// widget must reflect it on every mount rather than re-asking as if nothing had been given.
export function EventRating({
  occurrenceId,
  value,
}: {
  occurrenceId: string;
  value?: number | null;
}) {
  const rate = useRateEvent(occurrenceId);
  // Fall back to what we just sent, for the gap before the refreshed list lands.
  const given =
    value ?? (rate.isSuccess ? (rate.variables?.rating ?? null) : null);

  // Read-only once given: re-rating was reported as a bug, not a feature.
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
