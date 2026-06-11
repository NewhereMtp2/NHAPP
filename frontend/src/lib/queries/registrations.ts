import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";

import { qk } from "./keys";

export interface MyRegistration {
  occurrence_id: string;
  event_id: string;
  event_slug: string;
  event_title: string;
  start_at: string;
  status: string;
  attendance_status: string;
}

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
