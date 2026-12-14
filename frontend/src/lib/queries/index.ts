// Server-state hooks (ADR-044). Thin wrappers over apiFetch via TanStack Query: cached, deduped
// by key, with mutations that invalidate precise keys. Split per domain; this barrel re-exports
// everything so consumers keep importing from "@/lib/queries".

export { qk } from "./keys";
export type { Publisher } from "./common";
export * from "./account";
export * from "./onboarding";
export * from "./events";
export * from "./geocoding";
export * from "./offers";
export * from "./images";
export * from "./registrations";
export * from "./recommendations";
export * from "./partner";
export * from "./admin";
export * from "./admin-recommendations";
export * from "./sources";
export * from "./invitations";
export * from "./checkin";
export * from "./matching";
export * from "./match-access";
export * from "./admin-backoffice";
export * from "./public";
export * from "./offer-wizard";
export * from "./legal";
