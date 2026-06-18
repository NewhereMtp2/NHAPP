import { useQuery } from "@tanstack/react-query";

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
export type SubscriptionRow = Schemas["SubscriptionRow"];
export type OccurrenceMatchStats = Schemas["OccurrenceMatchStats"];
export type MemberMatchRow = Schemas["MemberMatchRow"];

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
