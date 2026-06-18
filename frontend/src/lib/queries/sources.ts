import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";
import type { Schemas } from "@/lib/api-schemas";

import { qk } from "./keys";

export type Source = Schemas["SourceResponse"];

// Configured ingestion sources for the back-office view (ADR-036).
export function useAdminSources() {
  return useQuery({
    queryKey: qk.adminSources,
    queryFn: () => apiFetch<Source[]>("/admin/sources"),
  });
}

// Trigger a source run from the back-office (idempotent — already-ingested records are skipped).
// Refreshes the sources list (counts/last-run) and the moderation queue.
export function useRunSource() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (sourceId: string) =>
      apiFetch<unknown[]>(`/admin/sources/${sourceId}/run`, { method: "POST" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.adminSources });
      void qc.invalidateQueries({ queryKey: qk.adminScraped });
    },
  });
}
