import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";
import type { Schemas } from "@/lib/api-schemas";

import { qk } from "./keys";

// Anonymous magic-link matching surface (ADR-024/049): the token is the only credential.
export type MatchAccessView = Schemas["MatchAccessView"];

export function useMatchAccess(token: string) {
  return useQuery({
    queryKey: qk.matchAccess(token),
    queryFn: () =>
      apiFetch<MatchAccessView>(
        `/match/access?token=${encodeURIComponent(token)}`,
      ),
    enabled: Boolean(token),
    retry: false,
  });
}

export function useMatchAccessIntent(token: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      to_participant_id: string;
      relationship_type: string;
    }) =>
      apiFetch<{ matched: boolean; match_id: string | null }>(
        `/match/access/match-intents?token=${encodeURIComponent(token)}`,
        { method: "POST", body: JSON.stringify(body) },
      ),
    onSuccess: () =>
      void qc.invalidateQueries({ queryKey: qk.matchAccess(token) }),
  });
}
