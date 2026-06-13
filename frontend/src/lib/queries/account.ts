import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { Locale } from "@/i18n";
import { apiFetch } from "@/lib/api";

import { qk } from "./keys";

export interface Me {
  id: string;
  email: string;
  display_name: string;
  city_id: string | null;
  locale: Locale;
  roles: string[];
}

export function useMe(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: qk.me,
    queryFn: () => apiFetch<Me>("/me"),
    enabled: options?.enabled ?? true,
  });
}

export interface Profile {
  display_name: string;
  social_visibility: string; // 'matches_only' | 'never'
  phone: string | null;
  whatsapp: string | null;
  telegram: string | null;
  instagram: string | null;
}

export function useProfile() {
  return useQuery({
    queryKey: qk.profile,
    queryFn: () => apiFetch<Profile>("/profile"),
  });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: object) =>
      apiFetch("/profile", { method: "PATCH", body: JSON.stringify(body) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.me });
      void qc.invalidateQueries({ queryKey: qk.profile });
      void qc.invalidateQueries({ queryKey: qk.events });
      void qc.invalidateQueries({ queryKey: qk.recommendations });
    },
  });
}

/** RGPD: download a full JSON export of the account's data (ADR-015/053). */
export function useExportAccount() {
  return useMutation({
    mutationFn: () => apiFetch<Record<string, unknown>>("/account/export"),
  });
}

/** RGPD: immediate account anonymization (ADR-015/053). Irreversible. */
export function useDeleteAccount() {
  return useMutation({
    mutationFn: () => apiFetch("/account/delete", { method: "POST" }),
  });
}

export function useSubscribe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (plan: "monthly" | "semiannual") => {
      const checkout = await apiFetch<{ subscription_id: string }>(
        "/billing/create-subscription-checkout",
        { method: "POST", body: JSON.stringify({ plan }) },
      );
      await apiFetch("/dev/stripe/complete", {
        method: "POST",
        body: JSON.stringify({
          kind: "subscription",
          id: checkout.subscription_id,
        }),
      });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.me });
      void qc.invalidateQueries({ queryKey: qk.events });
      void qc.invalidateQueries({ queryKey: qk.registrations });
      void qc.invalidateQueries({ queryKey: qk.recommendations });
      void qc.invalidateQueries({ queryKey: qk.accountSubscription });
    },
  });
}

export interface SubscriptionStatus {
  status: string; // 'none' | 'incomplete' | 'active' | 'canceled'
  is_active: boolean;
  plan: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  canceled_at: string | null;
}

/** Current subscription status for the account view (ADR-059). */
export function useSubscription() {
  return useQuery({
    queryKey: qk.accountSubscription,
    queryFn: () => apiFetch<SubscriptionStatus>("/account/subscription"),
  });
}

/** Cancel at period end (ADR-059): keep access until the paid period ends, then no renewal. */
export function useCancelSubscription() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiFetch<SubscriptionStatus>("/account/cancel-subscription", {
        method: "POST",
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.accountSubscription });
      void qc.invalidateQueries({ queryKey: qk.me });
    },
  });
}
