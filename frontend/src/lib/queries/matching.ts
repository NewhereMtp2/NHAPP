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

/**
 * Block someone straight from the connections list (ADR-079).
 *
 * The occurrence-scoped variant above needs the event where you met; from "Rencontres" you only
 * know the person — and that is the screen where you actually want the button.
 */
export function useBlockUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) =>
      apiFetch("/matches/block", {
        method: "POST",
        body: JSON.stringify({ user_id: userId }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.matches });
      void qc.invalidateQueries({ queryKey: qk.registrations });
    },
  });
}

/** Report someone from the connections list — same admin queue as the participant flow. */
export function useReportUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      user_id: string;
      reason: string;
      details?: string | null;
    }) =>
      apiFetch("/matches/report", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.matches }),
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
