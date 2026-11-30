import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";
import type { Schemas } from "@/lib/api-schemas";

import { qk } from "./keys";

export type OfferSummary = Schemas["OfferSummary"];
export type OfferDetail = Schemas["OfferDetail"];
export type OfferPage = Schemas["OfferPage"];
// Request body kept hand-written: the OfferCreate schema carries server-defaulted fields
// (source_locale, is_featured) the offer form does not send.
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

// Published offers scoped to a publisher (partner page) or NewHere (brand page), ADR-048.
export function usePublisherOffers(opts: {
  partnerId?: string;
  firstParty?: boolean;
}) {
  const params = new URLSearchParams();
  if (opts.partnerId) params.set("partner_id", opts.partnerId);
  if (opts.firstParty) params.set("first_party", "true");
  const qs = params.toString();
  return useQuery({
    queryKey: [...qk.offers, "publisher", qs],
    queryFn: () => apiFetch<OfferSummary[]>(`/offers?${qs}`),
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

// Paginated, first-party admin offers list (ADR-064), keyed under qk.newhereOffers so create/
// update invalidations (prefix match) refresh every page.
// NewHere first-party offers, filtered by lifecycle: "active" = everything but archived
// (default), or "archived" (ADR-073).
export function useNewhereOffersPage(
  limit: number,
  offset: number,
  status: "active" | "archived" = "active",
) {
  return useQuery({
    queryKey: [...qk.newhereOffers, "page", limit, offset, status],
    queryFn: () =>
      apiFetch<OfferPage>(
        `/admin/offers?first_party=true&status=${status}&limit=${limit}&offset=${offset}`,
      ),
    placeholderData: keepPreviousData,
  });
}

// Partner offers awaiting NewHere review (ADR-072) — the admin moderation queue.
export function useOffersPendingReview() {
  return useQuery({
    queryKey: [...qk.offers, "pending-review"],
    queryFn: () =>
      apiFetch<OfferPage>(`/admin/offers?status=pending_review&limit=100`),
  });
}

// Full offer definition (for prefilling the edit form). Enabled only when an id is set.
export function useOfferDetail(id: string | null) {
  return useQuery({
    queryKey: [...qk.offers, "detail", id],
    queryFn: () => apiFetch<OfferDetail>(`/offers/${id}`),
    enabled: Boolean(id),
  });
}

// Edit an offer definition via PATCH (ADR-026); the server regenerates translations on
// title/description change (ADR-022).
export function useUpdateNewhereOffer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: object }) =>
      apiFetch(`/offers/${id}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.offers });
      void qc.invalidateQueries({ queryKey: qk.newhereOffers });
    },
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

export function useDeleteOffer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch(`/offers/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.offers });
      void qc.invalidateQueries({ queryKey: qk.newhereOffers });
      void qc.invalidateQueries({ queryKey: qk.partnerOffers });
    },
  });
}

export function useModerateOffer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      decision,
      reason,
    }: {
      id: string;
      decision: "approve" | "reject";
      reason?: string;
    }) =>
      apiFetch(`/admin/offers/${id}/${decision}`, {
        method: "POST",
        body: decision === "reject" ? JSON.stringify({ reason }) : undefined,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.offers });
      void qc.invalidateQueries({ queryKey: qk.newhereOffers });
      void qc.invalidateQueries({ queryKey: qk.partnerOffers });
    },
  });
}

// Duplicate into a draft (ADR-086); see `useDuplicateEvent`.
export function useDuplicateOffer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, title }: { id: string; title?: string }) =>
      apiFetch<Schemas["OfferDetail"]>(`/offers/${id}/duplicate`, {
        method: "POST",
        body: JSON.stringify({ title: title ?? null }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.offers });
      void qc.invalidateQueries({ queryKey: qk.newhereOffers });
      void qc.invalidateQueries({ queryKey: qk.partnerOffers });
    },
  });
}

export function useRedeemOffer() {
  const qc = useQueryClient();
  return useMutation({
    // `promoCode` is the partner's own coupon for this service/product (ADR-085); optional.
    mutationFn: ({
      offerId,
      promoCode,
    }: {
      offerId: string;
      promoCode?: string | null;
    }) =>
      apiFetch<Schemas["OfferRedemptionResponse"]>(
        `/offers/${offerId}/redeem`,
        {
          method: "POST",
          body: JSON.stringify({ promo_code: promoCode || null }),
        },
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.offers }),
  });
}
