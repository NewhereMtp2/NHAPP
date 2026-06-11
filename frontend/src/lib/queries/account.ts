import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";

import { qk } from "./keys";

export interface Me {
  id: string;
  email: string;
  display_name: string;
  city_id: string | null;
  roles: string[];
}

export function useMe() {
  return useQuery({ queryKey: qk.me, queryFn: () => apiFetch<Me>("/me") });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: object) =>
      apiFetch("/profile", { method: "PATCH", body: JSON.stringify(body) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.me });
      void qc.invalidateQueries({ queryKey: qk.events });
      void qc.invalidateQueries({ queryKey: qk.recommendations });
    },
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
