import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";

import { qk } from "./keys";

export interface Attendee {
  participant_id: string;
  access: string; // 'free' | 'paid'
  name: string | null;
  email: string | null;
  attendance_status: string;
  checkin_method: string | null;
  checked_in_at: string | null;
}
export interface OccurrenceOption {
  id: string;
  start_at: string;
  registered_count: number;
}
export interface ManageOccurrence {
  occurrence_id: string;
  event_title: string;
  start_at: string;
  occurrences: OccurrenceOption[];
  checkin_code: string | null;
  checkin_url: string;
  qr_svg: string;
  registered_count: number;
  attended_count: number;
  attendees: Attendee[];
}

export function useOccurrenceManage(occurrenceId: string) {
  return useQuery({
    queryKey: qk.occurrenceManage(occurrenceId),
    queryFn: () =>
      apiFetch<ManageOccurrence>(`/occurrences/${occurrenceId}/manage`),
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
    mutationFn: () =>
      apiFetch<{ status: string; refunds: unknown[]; notified: number }>(
        `/occurrences/${occurrenceId}/cancel`,
        { method: "POST" },
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.occurrenceManage(occurrenceId) });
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
