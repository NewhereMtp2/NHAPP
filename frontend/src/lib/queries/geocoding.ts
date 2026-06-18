import { useQuery } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";
import type { Schemas } from "@/lib/api-schemas";

export type GeocodeResult = Schemas["GeocodeResult"];

// Address autocomplete via the backend Photon proxy (ADR-065). Enabled only for queries ≥ 3 chars;
// results are cached briefly since the same prefix is re-typed often.
export function useGeocode(query: string) {
  return useQuery({
    queryKey: ["geocode", query],
    queryFn: () =>
      apiFetch<GeocodeResult[]>(`/geocode?q=${encodeURIComponent(query)}`),
    enabled: query.trim().length >= 3,
    staleTime: 5 * 60_000,
  });
}
