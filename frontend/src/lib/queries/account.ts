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
    },
  });
}
