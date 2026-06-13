// Cross-domain view-model types.
import type { Schemas } from "@/lib/api-schemas";

// Who published an event/offer — partner or NewHere first-party brand (ADR-048).
export type Publisher = Schemas["PublisherInfo"];
