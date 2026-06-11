// Cross-domain view-model types.

// Who published an event/offer — partner or NewHere first-party brand (ADR-048).
export interface Publisher {
  name: string;
  logo_url: string | null;
  website_url: string | null;
  is_first_party: boolean;
}
