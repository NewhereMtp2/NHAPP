import { useQuery } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";

import { qk } from "./keys";

export interface Reco {
  event_id: string;
  score: number;
  reason: string;
}

export function useRecommendations() {
  return useQuery({
    queryKey: qk.recommendations,
    queryFn: async () =>
      (await apiFetch<{ items: Reco[] }>("/recommendations/events")).items,
  });
}
