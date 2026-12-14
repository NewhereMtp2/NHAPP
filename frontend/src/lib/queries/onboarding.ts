import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";
import type { Schemas } from "@/lib/api-schemas";

import { qk } from "./keys";

// Arrival referential + A1 onboarding (ADR-091). The state is derived server-side: `next_key` is
// the first unanswered question, which is all resume needs.
export type OnboardingState = Schemas["OnboardingState"];
export type OnboardingKey =
  | "arrival_month"
  | "situation"
  | "districts"
  | "languages"
  | "priority_needs";
export type DistrictSector = Schemas["DistrictSector"];

export function useOnboarding() {
  return useQuery({
    queryKey: qk.onboarding,
    queryFn: () => apiFetch<OnboardingState>("/profile/onboarding"),
  });
}

export function useDistricts() {
  return useQuery({
    queryKey: qk.districts,
    queryFn: () => apiFetch<DistrictSector[]>("/profile/districts"),
    staleTime: Infinity,
  });
}

export function useAnswerOnboarding() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      key,
      value,
      otherText,
      skipped = false,
      source = "onboarding_a1",
    }: {
      key: OnboardingKey;
      value?: unknown;
      otherText?: string;
      skipped?: boolean;
      source?: "onboarding_a1" | "activation_b1" | "profile";
    }) =>
      apiFetch<OnboardingState>(`/profile/onboarding/${key}`, {
        method: "PUT",
        body: JSON.stringify({
          value,
          other_text: otherText || null,
          skipped,
          source,
        }),
      }),
    onSuccess: (state) => {
      qc.setQueryData(qk.onboarding, state);
      void qc.invalidateQueries({ queryKey: qk.profile, exact: true });
      // Answers feed the ranking (ADR-091): refresh what Discover shows.
      void qc.invalidateQueries({ queryKey: qk.recommendations });
      void qc.invalidateQueries({ queryKey: qk.offerRecommendations });
    },
  });
}
