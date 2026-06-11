import { useQuery } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";

import { qk } from "./keys";

// Read-only admin back-office surfaces (ADR-055). Everything is city-scoped server-side.

export interface AdminMetrics {
  members_total: number;
  members_with_city: number;
  members_new_30d: number;
  subs_active: number;
  subs_active_monthly: number;
  subs_active_semiannual: number;
  ticket_revenue_cents_total: number;
  ticket_revenue_cents_30d: number;
  events_published: number;
  occurrences_upcoming: number;
  registrations_total: number;
  attended_total: number;
  occurrences_sold_out: number;
  offers_published: number;
  offer_redemptions_total: number;
  match_intents_total: number;
  matches_total: number;
  ingestion_pending: number;
  ingestion_duplicates: number;
  reports_open: number;
  notifications_sent_30d: number;
  notifications_failed_30d: number;
}

export interface AdminUserRow {
  id: string;
  email: string;
  display_name: string;
  city_name: string | null;
  plan: string | null;
  subscription_status: string | null;
  registrations_count: number;
  roles: string[];
}

export interface AdminAuditRow {
  id: string;
  admin_email: string | null;
  action: string;
  entity_type: string;
  summary: string;
  created_at: string;
}

export interface SubPlanStatusCount {
  plan: string;
  status: string;
  count: number;
}
export interface PaymentSummary {
  orders_paid: number;
  gross_cents: number;
  refunded_cents: number;
  net_cents: number;
  gross_cents_30d: number;
  subscriptions: SubPlanStatusCount[];
}
export interface EventRevenueRow {
  occurrence_id: string;
  event_title: string;
  start_at: string;
  orders_paid: number;
  tickets_paid: number;
  tickets_refunded: number;
  gross_cents: number;
  refunded_cents: number;
  net_cents: number;
  currency: string;
}
export interface SubscriptionRow {
  user_id: string;
  email: string;
  plan: string;
  status: string;
  current_period_end: string | null;
  promo_code: string | null;
}
export interface OccurrenceMatchStats {
  occurrence_id: string;
  event_title: string;
  start_at: string;
  participants: number;
  matchable: number;
  intents: number;
  matches: number;
  conversion: number;
}
export interface MemberMatchRow {
  match_id: string;
  event_title: string;
  a_name: string;
  b_name: string;
  a_is_account: boolean;
  b_is_account: boolean;
  type_a: string;
  type_b: string;
  status: string;
  matched_at: string;
}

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
