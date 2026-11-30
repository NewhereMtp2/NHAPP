import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";
import type { Schemas } from "@/lib/api-schemas";

import { qk } from "./keys";

// Read-only admin back-office surfaces (ADR-055). Everything is city-scoped server-side.
// All shapes are generated from the backend Pydantic schemas (see api-schemas.ts).

export type AdminMetrics = Schemas["AdminMetrics"];
export type AdminUserRow = Schemas["AdminUserRow"];
export type AdminAuditRow = Schemas["AdminAuditRow"];
export type SubPlanStatusCount = Schemas["SubPlanStatusCount"];
export type PaymentSummary = Schemas["PaymentSummary"];
export type EventRevenueRow = Schemas["EventRevenueRow"];
export type RevenueBreakdownRow = Schemas["RevenueBreakdownRow"];
export type SubscriptionRow = Schemas["SubscriptionRow"];
export type OccurrenceMatchStats = Schemas["OccurrenceMatchStats"];
export type MemberMatchRow = Schemas["MemberMatchRow"];
export type AdminMemberDetail = Schemas["AdminMemberDetail"];

export function useAdminDashboard() {
  return useQuery({
    queryKey: qk.adminDashboard,
    queryFn: () => apiFetch<AdminMetrics>("/admin/dashboard"),
  });
}

export function useAdminUsers(q: string) {
  return useQuery({
    queryKey: qk.adminUsers(q),
    queryFn: () =>
      apiFetch<AdminUserRow[]>(
        `/admin/users${q ? `?q=${encodeURIComponent(q)}` : ""}`,
      ),
  });
}

/** The member sheet: one account, whole (ADR-080). */
export function useAdminMember(id: string | null) {
  return useQuery({
    queryKey: qk.adminMember(id ?? ""),
    queryFn: () => apiFetch<AdminMemberDetail>(`/admin/users/${id}`),
    enabled: Boolean(id),
  });
}

/** Suspend or reinstate an account (ADR-079). */
export function useSetMemberSuspension() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, suspended }: { id: string; suspended: boolean }) =>
      apiFetch(`/admin/users/${id}/suspension`, {
        method: "POST",
        body: JSON.stringify({ suspended }),
      }),
    onSuccess: (_res, { id }) => {
      void qc.invalidateQueries({ queryKey: qk.adminMember(id) });
      void qc.invalidateQueries({ queryKey: ["admin", "users"] });
      void qc.invalidateQueries({ queryKey: ["admin", "reports"] });
    },
  });
}

/** Delete a member on their behalf — same anonymization as a self-service erasure (ADR-015/080). */
export function useDeleteMember() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/admin/users/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin", "users"] });
      void qc.invalidateQueries({ queryKey: qk.adminDashboard });
    },
  });
}

export function useAdminAuditLogs() {
  return useQuery({
    queryKey: qk.adminAuditLogs,
    queryFn: () => apiFetch<AdminAuditRow[]>("/admin/audit-logs"),
  });
}

export type ActivityItem = Schemas["ActivityItem"];

// Coarse admin activity feed (ADR-068). `types` is a CSV of activity types to keep ("" = all).
export function useAdminActivity(types: string) {
  return useQuery({
    queryKey: qk.adminActivity(types || "all"),
    queryFn: () =>
      apiFetch<ActivityItem[]>(
        `/admin/activity${types ? `?types=${encodeURIComponent(types)}` : ""}`,
      ),
  });
}

export function usePaymentSummary() {
  return useQuery({
    queryKey: qk.paymentSummary,
    queryFn: () => apiFetch<PaymentSummary>("/admin/payments/summary"),
  });
}

export function useEventRevenue() {
  return useQuery({
    queryKey: qk.eventRevenue,
    queryFn: () => apiFetch<EventRevenueRow[]>("/admin/payments/events"),
  });
}

// Ticket revenue grouped by category / partner / month over an optional window (ADR-087).
export function useRevenueBreakdown(
  by: "category" | "partner" | "month",
  since: string,
  until: string,
) {
  return useQuery({
    queryKey: qk.revenueBreakdown(by, since, until),
    queryFn: () => {
      const params = new URLSearchParams({ by });
      if (since) params.set("since", new Date(since).toISOString());
      // `until` is exclusive server-side, so the picked day is included in full.
      if (until)
        params.set("until", new Date(`${until}T23:59:59`).toISOString());
      return apiFetch<RevenueBreakdownRow[]>(
        `/admin/payments/breakdown?${params.toString()}`,
      );
    },
  });
}

export function useSubscriptions() {
  return useQuery({
    queryKey: qk.subscriptions,
    queryFn: () => apiFetch<SubscriptionRow[]>("/admin/payments/subscriptions"),
  });
}

export function useMatchingOccurrences() {
  return useQuery({
    queryKey: qk.matchingOccurrences,
    queryFn: () =>
      apiFetch<OccurrenceMatchStats[]>("/admin/matching/occurrences"),
  });
}

export function useMemberMatches() {
  return useQuery({
    queryKey: qk.memberMatches,
    queryFn: () => apiFetch<MemberMatchRow[]>("/admin/matching/matches"),
  });
}

export type MatchInvitesResponse = Schemas["MatchInvitesResponse"];

// Manually send the post-event match prompts for one occurrence (ADR-050/024) — reuses the existing
// ownership-scoped match-invites endpoint. Idempotent server-side (prompted_at); refreshes the funnel
// so the prompted counts / status update in place. Table-friendly: the occurrence id is the variable.
export function useSendOccurrenceInvites() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (occurrenceId: string) =>
      apiFetch<MatchInvitesResponse>(
        `/occurrences/${occurrenceId}/match-invites`,
        { method: "POST" },
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.matchingOccurrences });
    },
  });
}
