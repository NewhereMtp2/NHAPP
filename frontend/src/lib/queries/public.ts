import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";
import type { Schemas } from "@/lib/api-schemas";

import { completeOrRedirect } from "./checkout";

export type PublicEventCard = Schemas["PublicEventCard"];
export type PublicOfferCard = Schemas["PublicOfferCard"];

export interface PublicEventFilters {
  category?: string;
  isFree?: boolean;
  q?: string;
}

// The embeddable lists (ADR-077). No auth, no session: these run inside an iframe on the
// corporate site, so nothing here may depend on a logged-in user.
export function usePublicEvents(
  filters: PublicEventFilters,
  limit: number,
  offset: number,
) {
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  });
  if (filters.category) params.set("category", filters.category);
  if (filters.isFree != null) params.set("is_free", String(filters.isFree));
  if (filters.q?.trim()) params.set("q", filters.q.trim());
  const qs = params.toString();
  return useQuery({
    queryKey: ["public", "events", qs],
    queryFn: () => apiFetch<Schemas["PublicEventPage"]>(`/public/events?${qs}`),
    placeholderData: keepPreviousData,
  });
}

export function usePublicOffers(
  filters: { offerType?: string; q?: string },
  limit: number,
  offset: number,
) {
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  });
  if (filters.offerType) params.set("offer_type", filters.offerType);
  if (filters.q?.trim()) params.set("q", filters.q.trim());
  const qs = params.toString();
  return useQuery({
    queryKey: ["public", "offers", qs],
    queryFn: () => apiFetch<Schemas["PublicOfferPage"]>(`/public/offers?${qs}`),
    placeholderData: keepPreviousData,
  });
}

// The app's /categories needs a session, so the embed reads the taxonomy from /public.
export function usePublicCategories() {
  return useQuery({
    queryKey: ["public", "categories"],
    queryFn: () => apiFetch<Schemas["PublicCategory"][]>("/public/categories"),
    staleTime: 5 * 60 * 1000,
  });
}

export interface PublicRegisterInput {
  occurrenceId: string;
  name: string;
  email: string;
  match_opt_in: boolean;
}

export function usePublicRegister() {
  // Anonymous iframe registration (ADR-017): no cached list to invalidate.
  return useMutation({
    mutationFn: ({
      occurrenceId,
      name,
      email,
      match_opt_in,
    }: PublicRegisterInput) =>
      apiFetch(`/public/occurrences/${occurrenceId}/register`, {
        method: "POST",
        body: JSON.stringify({ name, email, match_opt_in }),
      }),
  });
}

// Anonymous paid checkout (ADR-017): create the order, then either complete it locally (stub) or
// redirect the buyer to the hosted Stripe Checkout (real mode) — see completeOrRedirect (ADR-058/066).
export function usePublicCheckout() {
  return useMutation({
    mutationFn: async ({
      occurrenceId,
      name,
      email,
      match_opt_in,
    }: PublicRegisterInput) => {
      const checkout = await apiFetch<Schemas["CheckoutResponse"]>(
        `/public/occurrences/${occurrenceId}/checkout`,
        {
          method: "POST",
          body: JSON.stringify({ name, email, match_opt_in }),
        },
      );
      await completeOrRedirect(checkout, {
        kind: "order",
        id: String(checkout.order_id),
      });
    },
  });
}
