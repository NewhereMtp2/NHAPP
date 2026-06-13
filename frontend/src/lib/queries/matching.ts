import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";

import { qk } from "./keys";

export interface Participant {
  participant_id: string;
  display_name: string;
}
export interface MatchContact {
  phone: string | null;
  whatsapp: string | null;
  telegram: string | null;
  instagram: string | null;
  email: string | null;
}
export interface MatchSummary {
  match_id: string;
  display_name: string;
  event_title: string;
  start_at: string;
  my_type: string;
  their_type: string;
  contact: MatchContact; // revealed channels of the matched person (ADR-024)
}

export function useParticipants(occurrenceId: string, enabled: boolean) {
  return useQuery({
    queryKey: qk.participants(occurrenceId),
    queryFn: () =>
      apiFetch<Participant[]>(`/occurrences/${occurrenceId}/participants`),
    enabled,
    retry: false,
  });
}

export function useMatches() {
  return useQuery({
    queryKey: qk.matches,
    queryFn: () => apiFetch<MatchSummary[]>("/matches"),
  });
}

export function useBlockParticipant(occurrenceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (participantId: string) =>
      apiFetch(
        `/occurrences/${occurrenceId}/participants/${participantId}/block`,
        {
          method: "POST",
        },
      ),
    onSuccess: () =>
      void qc.invalidateQueries({ queryKey: qk.participants(occurrenceId) }),
  });
}

export function useRateEvent(occurrenceId: string) {
  return useMutation({
    mutationFn: (body: { rating: number; comment?: string | null }) =>
      apiFetch(`/occurrences/${occurrenceId}/rate`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
  });
}

export function useMatchIntent(occurrenceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      to_participant_id: string;
      relationship_type: string;
    }) =>
      apiFetch<{ matched: boolean; match_id: string | null }>(
        `/occurrences/${occurrenceId}/match-intents`,
        { method: "POST", body: JSON.stringify(body) },
      ),
    onSuccess: (res) => {
      if (res.matched) void qc.invalidateQueries({ queryKey: qk.matches });
    },
  });
}
