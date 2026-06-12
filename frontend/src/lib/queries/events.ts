import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";

import type { Publisher } from "./common";
import { qk } from "./keys";

export interface EventSummary {
  id: string;
  slug: string;
  title: string;
  status: string;
  is_free: boolean;
  price_cents: number | null;
  next_occurrence_start: string | null;
  publisher: Publisher;
  is_featured?: boolean;
  cover_url: string | null;
}
export interface Category {
  slug: string;
  label: string;
}

export function useEvents() {
  // Member surface: published only — even for staff (admins see drafts via the admin surfaces,
  // not the consumer dashboard). Avoids offering "register" on a draft (→ 404).
  return useQuery({
    queryKey: qk.events,
    queryFn: () => apiFetch<EventSummary[]>("/events?status=published"),
  });
}

export function useCategories() {
  return useQuery({
    queryKey: qk.categories,
    queryFn: () => apiFetch<Category[]>("/categories"),
  });
}

export function useNewhereEvents() {
  // Staff call (no status filter → all statuses), kept to first-party (NewHere) events.
  return useQuery({
    queryKey: qk.newhereEvents,
    queryFn: async () =>
      (await apiFetch<EventSummary[]>("/events")).filter(
        (e) => e.publisher.is_first_party,
      ),
  });
}

export function usePartnerEvents(enabled: boolean) {
  return useQuery({
    queryKey: qk.partnerEvents,
    queryFn: () => apiFetch<EventSummary[]>("/partner/events"),
    enabled,
  });
}

export function useRegisterToEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (slug: string) => {
      const detail = await apiFetch<{ occurrences: { id: string }[] }>(
        `/events/${slug}`,
      );
      const occ = detail.occurrences[0];
      if (!occ) throw new Error("Aucune date disponible");
      await apiFetch(`/occurrences/${occ.id}/register`, { method: "POST" });
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.registrations }),
  });
}

// Buy a paid-event ticket. Resolves the next occurrence from the slug, creates a checkout order,
// then completes it (stub flow via /dev/stripe/complete). In real Stripe mode the order would be
// paid via the hosted Checkout redirect instead (ADR-008/058).
export function useBuyTicket() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (slug: string) => {
      const detail = await apiFetch<{ occurrences: { id: string }[] }>(
        `/events/${slug}`,
      );
      const occ = detail.occurrences[0];
      if (!occ) throw new Error("Aucune date disponible");
      const order = await apiFetch<{ order_id: string }>(
        `/occurrences/${occ.id}/checkout`,
        { method: "POST", body: JSON.stringify({}) },
      );
      await apiFetch("/dev/stripe/complete", {
        method: "POST",
        body: JSON.stringify({ kind: "order", id: order.order_id }),
      });
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.registrations }),
  });
}

export function useCreateEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: object) =>
      apiFetch("/events", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.partnerEvents }),
  });
}

export function useCreateNewhereEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: object) =>
      apiFetch("/events", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.events }); // member /app list
      void qc.invalidateQueries({ queryKey: qk.newhereEvents }); // admin NewHere list
    },
  });
}

export function useSetEventStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      status,
    }: {
      id: string;
      status: "draft" | "published";
    }) =>
      apiFetch(`/events/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.partnerEvents }),
  });
}
