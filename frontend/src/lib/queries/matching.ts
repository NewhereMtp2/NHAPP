import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";
import type { Schemas } from "@/lib/api-schemas";

import { qk } from "./keys";

export type Participant = Schemas["ParticipantResponse"];
export type MatchContact = Schemas["MatchContact"];
export type MatchSummary = Schemas["MatchSummary"];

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
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { rating: number; comment?: string | null }) =>
      apiFetch(`/occurrences/${occurrenceId}/rate`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
    // The rating lives on the registration row, which is what renders it back.
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.registrations }),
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
      // The list carries `my_intent`/`matched`, so it must refresh on every intent — not only
      // when one turns into a match.
      void qc.invalidateQueries({ queryKey: qk.participants(occurrenceId) });
      if (res.matched) void qc.invalidateQueries({ queryKey: qk.matches });
    },
  });
}
