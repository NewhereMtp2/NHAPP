import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";

import { useTranslation } from "@/i18n";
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
  const { locale } = useTranslation();
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  });
  if (filters.category) params.set("category", filters.category);
  if (filters.isFree != null) params.set("is_free", String(filters.isFree));
  if (filters.q?.trim()) params.set("q", filters.q.trim());
  params.set("lang", locale); // titles/descriptions in the visitor's language (ADR-100)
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
  const { locale } = useTranslation();
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  });
  if (filters.offerType) params.set("offer_type", filters.offerType);
  if (filters.q?.trim()) params.set("q", filters.q.trim());
  params.set("lang", locale);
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
  matching_consent: boolean; // distinct matching consent, required with match_opt_in (ADR-096)
  // Porte B (ADR-093): both boxes mandatory server-side; `ref` = partner tracking code.
  adult_confirmed: boolean;
  terms_accepted: boolean;
  locale: string;
  ref: string | null;
}

export function usePublicRegister() {
  // Anonymous iframe registration (ADR-017): no cached list to invalidate.
  return useMutation({
    mutationFn: ({ occurrenceId, ...body }: PublicRegisterInput) =>
      apiFetch<Schemas["AnonymousRegisterResponse"]>(
        `/public/occurrences/${occurrenceId}/register`,
        { method: "POST", body: JSON.stringify(body) },
      ),
  });
}

// Anonymous paid checkout (ADR-017): create the order, then either complete it locally (stub) or
// redirect the buyer to the hosted Stripe Checkout (real mode) — see completeOrRedirect (ADR-058/066).
export function usePublicCheckout() {
  return useMutation({
    mutationFn: async ({ occurrenceId, ...body }: PublicRegisterInput) => {
      const checkout = await apiFetch<Schemas["CheckoutResponse"]>(
        `/public/occurrences/${occurrenceId}/checkout`,
        { method: "POST", body: JSON.stringify(body) },
      );
      await completeOrRedirect(checkout, {
        kind: "order",
        id: String(checkout.order_id),
      });
      return checkout;
    },
  });
}

/** « Prévenez-moi » on a sold-out occurrence (ADR-093). */
export function usePublicWaitlist() {
  return useMutation({
    mutationFn: ({
      occurrenceId,
      ...body
    }: {
      occurrenceId: string;
      email: string;
      locale: string;
      ref: string | null;
    }) =>
      apiFetch(`/public/occurrences/${occurrenceId}/waitlist`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
  });
}

/** B-3 confirmation after the Stripe return; polls until the webhook has marked it paid. */
export function usePublicOrder(orderId: string | null) {
  return useQuery({
    queryKey: ["public", "order", orderId],
    queryFn: () =>
      apiFetch<Schemas["GuestOrderStatus"]>(`/public/orders/${orderId}`),
    enabled: !!orderId,
    refetchInterval: (q) => (q.state.data?.status === "pending" ? 2000 : false),
  });
}

// One-click opt-out of M6 « Activer le matching » from the email link (ADR-096).
export function useJourneyUnsubscribe() {
  return useMutation({
    mutationFn: (body: { email: string; t: string }) =>
      apiFetch("/public/journey-unsubscribe", {
        method: "POST",
        body: JSON.stringify(body),
      }),
  });
}
