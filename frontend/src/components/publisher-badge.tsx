import type { Publisher } from "@/lib/queries";

// Renders who published an event/offer (ADR-048): partner or NewHere, identically — logo (when
// available) + name. First-party content gets a subtle accent so NewHere is recognizable.
export function PublisherBadge({ publisher }: { publisher: Publisher }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      {publisher.logo_url ? (
        <img
          src={publisher.logo_url}
          alt=""
          className="h-4 w-4 rounded-full object-cover"
          loading="lazy"
        />
      ) : null}
      <span
        className={
          publisher.is_first_party ? "font-medium text-foreground" : undefined
        }
      >
        {publisher.name}
      </span>
    </span>
  );
}
