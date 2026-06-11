// Centralized TanStack Query keys (ADR-044). One place so invalidations stay consistent.
export const qk = {
  me: ["me"] as const,
  events: ["events"] as const,
  offers: ["offers"] as const,
  categories: ["categories"] as const,
  partnerContext: ["partner", "context"] as const,
  partnerEvents: ["partner", "events"] as const,
  partnerOffers: ["partner", "offers"] as const,
  adminScraped: ["admin", "scraped"] as const,
  adminCities: ["admin", "cities"] as const,
  adminPartners: ["admin", "partners"] as const,
  registrations: ["registrations"] as const,
  matches: ["matches"] as const,
  recommendations: ["recommendations"] as const,
  occurrenceManage: (id: string) => ["occurrence", "manage", id] as const,
  participants: (id: string) => ["occurrence", "participants", id] as const,
  invitation: (token: string) => ["invitation", token] as const,
};
