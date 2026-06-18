import { useMutation } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";
import type { Schemas } from "@/lib/api-schemas";

export type UserRecommendations = Schemas["AdminUserRecommendations"];
export type RecommendationItem = Schemas["AdminRecommendationItem"];
export type SendRecommendationsResult = Schemas["SendRecommendationsResponse"];

// Back-office recommendation curation (ADR-067). Compute is an on-demand action (not cached): the
// admin triggers it, reviews the scored matches, then sends the selected (user, event) pairs.
export function useComputeRecommendations() {
  return useMutation({
    mutationFn: (perUser: number) =>
      apiFetch<UserRecommendations[]>(
        `/admin/recommendations/compute?per_user=${perUser}`,
        { method: "POST" },
      ),
  });
}

export function useSendRecommendations() {
  return useMutation({
    mutationFn: (pairs: { user_id: string; event_id: string }[]) =>
      apiFetch<SendRecommendationsResult>("/admin/recommendations/send", {
        method: "POST",
        body: JSON.stringify({ pairs }),
      }),
  });
}
