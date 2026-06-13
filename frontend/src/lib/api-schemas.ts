// Short alias over the generated OpenAPI types (src/lib/api-types.ts, produced by `make types`).
// Use `Schemas["SubscriptionStatusResponse"]` instead of redeclaring backend response shapes by
// hand. Source of truth = the FastAPI Pydantic schemas; regenerate after any contract change.
import type { components } from "./api-types";

export type Schemas = components["schemas"];
