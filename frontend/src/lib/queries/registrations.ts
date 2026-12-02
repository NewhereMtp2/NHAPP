import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";
import type { Schemas } from "@/lib/api-schemas";

import { qk } from "./keys";

export type MyRegistration = Schemas["MyRegistration"];

export function useMyRegistrations() {
  return useQuery({
    queryKey: qk.registrations,
    queryFn: () => apiFetch<MyRegistration[]>("/me/registrations"),
  });
}

export function useCancelRegistration() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (occurrenceId: string) =>
      apiFetch(`/occurrences/${occurrenceId}/cancel-registration`, {
        method: "POST",
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.registrations }),
  });
}

export type MatchingForm = {
  interests?: string[];
  languages?: string[];
  context?: "friend" | "pro" | "both";
  consent?: boolean;
};

// Per-event opt-in/out of matching, for a free or paid attendee (ADR-024). Turning it on carries
// the B-5 form — interests, languages, context, explicit consent (ADR-095).
export function useSetMatchable() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      occurrenceId,
      optIn,
      form,
    }: {
      occurrenceId: string;
      optIn: boolean;
      form?: MatchingForm;
    }) =>
      apiFetch(`/occurrences/${occurrenceId}/matchable`, {
        method: "POST",
        body: JSON.stringify({ opt_in: optIn, ...form }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.registrations });
      void qc.invalidateQueries({ queryKey: qk.matchingProfile });
      void qc.invalidateQueries({ queryKey: qk.onboarding });
    },
  });
}

// What the B-5 form already knows: prefilled, never asked twice (ADR-095).
export function useMatchingProfile(enabled = true) {
  return useQuery({
    queryKey: qk.matchingProfile,
    queryFn: () => apiFetch<Schemas["MatchingProfile"]>("/profile/matching"),
    enabled,
  });
}
