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

// Per-event opt-in/out of matching, for a free or paid attendee (ADR-024).
export function useSetMatchable() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      occurrenceId,
      optIn,
    }: {
      occurrenceId: string;
      optIn: boolean;
    }) =>
      apiFetch(`/occurrences/${occurrenceId}/matchable`, {
        method: "POST",
        body: JSON.stringify({ opt_in: optIn }),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.registrations }),
  });
}
