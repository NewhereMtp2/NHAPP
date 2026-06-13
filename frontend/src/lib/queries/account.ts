import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { Locale } from "@/i18n";
import { apiFetch } from "@/lib/api";
import type { Schemas } from "@/lib/api-schemas";

import { qk } from "./keys";

// Generated from the backend Pydantic schemas (see api-schemas.ts). `locale` is narrowed to the
// app's Locale union (the backend types it as a plain string).
export type Me = Omit<Schemas["MeResponse"], "locale"> & { locale: Locale };

export function useMe(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: qk.me,
    queryFn: () => apiFetch<Me>("/me"),
    enabled: options?.enabled ?? true,
  });
}

export type Profile = Schemas["ProfileResponse"];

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

export type SubscriptionStatus = Schemas["SubscriptionStatusResponse"];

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
