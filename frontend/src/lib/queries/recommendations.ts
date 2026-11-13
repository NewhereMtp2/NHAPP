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

export type OfferReco = Schemas["OfferRecommendationItem"];

/** Services & produits matched to the member, for Discover (ADR-090). */
export function useOfferRecommendations() {
  return useQuery({
    queryKey: qk.offerRecommendations,
    queryFn: async () =>
      (await apiFetch<{ items: OfferReco[] }>("/recommendations/offers")).items,
  });
}
