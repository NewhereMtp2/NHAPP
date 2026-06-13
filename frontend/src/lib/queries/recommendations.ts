import { useQuery } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";
import type { Schemas } from "@/lib/api-schemas";

import { qk } from "./keys";

export type Reco = Schemas["RecommendationItem"];

export function useRecommendations() {
  return useQuery({
    queryKey: qk.recommendations,
    queryFn: async () =>
      (await apiFetch<{ items: Reco[] }>("/recommendations/events")).items,
  });
}
