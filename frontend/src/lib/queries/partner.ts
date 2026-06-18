import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";
import type { Schemas } from "@/lib/api-schemas";

import { qk } from "./keys";

export type PartnerCtx = Schemas["PartnerContext"];

export function usePartnerContext() {
  return useQuery({
    queryKey: qk.partnerContext,
    queryFn: () => apiFetch<PartnerCtx[]>("/partner/context"),
  });
}

export type PartnerPromo = Schemas["PromoResponse"];

// Subscription discount coupons the partner owns (ADR-025, partner.md).
export function usePartnerPromos() {
  return useQuery({
    queryKey: qk.partnerPromos,
    queryFn: () => apiFetch<PartnerPromo[]>("/partner/promo-codes"),
  });
}

export function useCreatePartnerPromo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Schemas["PartnerPromoCreate"]) =>
      apiFetch<PartnerPromo>("/partner/promo-codes", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.partnerPromos }),
  });
}
