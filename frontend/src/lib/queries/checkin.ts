import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";
import type { Schemas } from "@/lib/api-schemas";

import { qk } from "./keys";

export type Attendee = Schemas["Attendee"];
export type OccurrenceOption = Schemas["OccurrenceOption"];
export type ManageOccurrence = Schemas["ManageOccurrence"];

export function useOccurrenceManage(occurrenceId: string) {
  return useQuery({
    queryKey: qk.occurrenceManage(occurrenceId),
    queryFn: () =>
      apiFetch<ManageOccurrence>(`/occurrences/${occurrenceId}/manage`),
    enabled: Boolean(occurrenceId),
  });
}

export function useSelfCheckin() {
  return useMutation({
    mutationFn: ({
      occurrenceId,
      code,
    }: {
      occurrenceId: string;
      code: string;
    }) =>
      apiFetch(`/occurrences/${occurrenceId}/check-in`, {
        method: "POST",
        body: JSON.stringify({ checkin_code: code }),
      }),
  });
}

export function useSendMatchPrompts(occurrenceId: string) {
  // Post-event "you can match" prompt to all matchable attendees (accounts + anonymous, ADR-050).
  return useMutation({
    mutationFn: () =>
      apiFetch<{ sent: number }>(`/occurrences/${occurrenceId}/match-invites`, {
        method: "POST",
      }),
  });
}

export function useCancelOccurrence(occurrenceId: string) {
  // Admin: cancel this date — frees capacity, logs the refund list, notifies attendees (ADR-031).
  const qc = useQueryClient();
  return useMutation({
    // partnerCaused: the partner asked for it → NewHere keeps its fee on refunds (ADR-107).
    mutationFn: (partnerCaused: boolean = false) =>
      apiFetch<{ status: string; refunds: unknown[]; notified: number }>(
        `/occurrences/${occurrenceId}/cancel`,
        {
          method: "POST",
          body: JSON.stringify({ partner_caused: partnerCaused }),
        },
      ),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: qk.occurrenceManage(occurrenceId),
      });
      void qc.invalidateQueries({ queryKey: qk.events });
    },
  });
}

export function useMarkAttendance(occurrenceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      participant_id: string;
      status: "attended" | "no_show";
    }) =>
      apiFetch(`/occurrences/${occurrenceId}/attendance`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
    onSuccess: () =>
      void qc.invalidateQueries({
        queryKey: qk.occurrenceManage(occurrenceId),
      }),
  });
}
