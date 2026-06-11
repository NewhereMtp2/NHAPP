import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";

import type { Publisher } from "./common";
import { qk } from "./keys";

export interface OfferSummary {
  id: string;
  partner_id: string | null; // null = NewHere first-party (ADR-048)
  city_id: string;
  title: string;
  offer_type: string;
  status: string;
  starts_at: string | null;
  ends_at: string | null;
  publisher: Publisher;
  is_featured?: boolean;
  cover_url: string | null;
  redeemed_by_me: boolean;
  redemption_count: number | null;
}
export interface OfferCreateInput {
  partner_id: string;
  title: string;
  description?: string | null;
  offer_type: string;
  starts_at?: string | null;
  ends_at?: string | null;
  status: "draft" | "published";
}

export function useOffers() {
  // Member surface: the API already returns published, in-window, city-scoped offers.
  return useQuery({
    queryKey: qk.offers,
    queryFn: () => apiFetch<OfferSummary[]>("/offers"),
  });
}

export function useNewhereOffers() {
  // Staff call (all statuses), kept to first-party (NewHere) offers.
  return useQuery({
    queryKey: qk.newhereOffers,
    queryFn: async () =>
      (await apiFetch<OfferSummary[]>("/offers")).filter(
        (o) => o.publisher.is_first_party,
      ),
  });
}

export function usePartnerOffers(enabled: boolean) {
  return useQuery({
    queryKey: qk.partnerOffers,
    queryFn: () => apiFetch<OfferSummary[]>("/partner/offers"),
    enabled,
  });
}

export function useCreateOffer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: OfferCreateInput) =>
      apiFetch("/offers", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.partnerOffers }),
  });
}

export function useCreateNewhereOffer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: object) =>
      apiFetch("/offers", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.offers }); // member /app list
      void qc.invalidateQueries({ queryKey: qk.newhereOffers }); // admin NewHere list
    },
  });
}

export function useSetOfferStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      status,
    }: {
      id: string;
      status: "draft" | "published" | "archived";
    }) =>
      apiFetch(`/offers/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.partnerOffers }),
  });
}

export function useRedeemOffer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (offerId: string) =>
      apiFetch(`/offers/${offerId}/redeem`, { method: "POST" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.offers }),
  });
}
