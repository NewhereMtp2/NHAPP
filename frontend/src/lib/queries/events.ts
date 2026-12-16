import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { translate } from "@/i18n";
import { standaloneLocale } from "@/i18n/standalone";
import { apiFetch } from "@/lib/api";
import type { Schemas } from "@/lib/api-schemas";

import { completeOrRedirect } from "./checkout";
import { qk } from "./keys";

export type EventSummary = Schemas["EventSummary"];
export type EventDetail = Schemas["EventDetail"];
export type EventPage = Schemas["EventPage"];
export type Category = Schemas["CategoryResponse"];
export type EventTranslations = Schemas["EventTranslations"];
export type EventTranslationUpdate = Schemas["EventTranslationUpdate"];

export function useEvents() {
  // Member surface: published only — even for staff (admins see drafts via the admin surfaces,
  // not the consumer dashboard). Avoids offering "register" on a draft (→ 404).
  return useQuery({
    queryKey: qk.events,
    queryFn: () => apiFetch<EventSummary[]>("/events?status=published"),
  });
}

export interface EventFilters {
  category?: string; // category slug
  isFree?: boolean | null; // true = free only, false = paid only, null/undefined = all
  startAfter?: string; // ISO — events with an occurrence on/after this date
  partnerId?: string; // a publisher's events (their profile page)
  firstParty?: boolean; // NewHere-published events (the brand page)
  enabled?: boolean;
}

function filterParams(filters: EventFilters): URLSearchParams {
  const params = new URLSearchParams({ status: "published" });
  if (filters.category) params.set("category", filters.category);
  if (filters.isFree != null) params.set("is_free", String(filters.isFree));
  if (filters.startAfter) params.set("start_after", filters.startAfter);
  if (filters.partnerId) params.set("partner_id", filters.partnerId);
  if (filters.firstParty) params.set("first_party", "true");
  return params;
}

// Filtered published events, single page (publisher/brand pages, bounded lists — user.md/ADR-048).
export function useFilteredEvents(filters: EventFilters) {
  const qs = filterParams(filters).toString();
  return useQuery({
    queryKey: [...qk.events, "filtered", qs],
    queryFn: () => apiFetch<EventSummary[]>(`/events?${qs}`),
    enabled: filters.enabled ?? true,
  });
}

// Page size for the member catalog finder (ADR-074). A full page implies there may be more.
export const EVENTS_PAGE_SIZE = 12;

// Offset-paginated published events for the "Trouver des événements" finder (ADR-074): "Charger
// plus" advances the offset so the catalog is reachable beyond the first page (partner events, which
// sort after first-party ones, were previously stranded past the 20-row cap). A filter change makes
// a new query key → paging restarts from offset 0.
export function useInfiniteFilteredEvents(filters: EventFilters) {
  const params = filterParams(filters);
  params.set("limit", String(EVENTS_PAGE_SIZE));
  const qs = params.toString();
  return useInfiniteQuery({
    queryKey: [...qk.events, "infinite", qs],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      apiFetch<EventSummary[]>(`/events?${qs}&offset=${pageParam}`),
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length === EVENTS_PAGE_SIZE
        ? allPages.length * EVENTS_PAGE_SIZE
        : undefined,
    enabled: filters.enabled ?? true,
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

// Paginated admin events list (ADR-064), filterable by provenance via `origin`
// (internal | scraped | partner; unset = all — partner events included). Server-side offset paging
// keeps the smooth page-to-page transition via keepPreviousData. Keyed under qk.newhereEvents so
// create/update invalidations (prefix match) refresh every page.
// Archived events are excluded server-side unless `status` asks for them by name, so the default
// list stays the working set and the "Archivés" tab is the only way to see withdrawn content.
export function useAdminEventsPage(
  limit: number,
  offset: number,
  origin?: "internal" | "scraped" | "partner",
  status?: string,
) {
  const originParam = origin ? `&origin=${origin}` : "";
  const statusParam = status ? `&status=${status}` : "";
  return useQuery({
    queryKey: [
      ...qk.newhereEvents,
      "page",
      limit,
      offset,
      origin ?? "all",
      status ?? "active",
    ],
    queryFn: () =>
      apiFetch<EventPage>(
        `/admin/events?limit=${limit}&offset=${offset}${originParam}${statusParam}`,
      ),
    placeholderData: keepPreviousData,
  });
}

// Full event definition (for prefilling the edit form or the detail page). Enabled only when a
// slug is set. An optional `locale` previews the content in another language (ADR-022): the server
// returns the translated title/description + the display_locale.
export function useEventDetail(slug: string | null, locale?: string) {
  return useQuery({
    queryKey: [...qk.events, "detail", slug, locale ?? ""],
    queryFn: () =>
      apiFetch<EventDetail>(
        locale ? `/events/${slug}?locale=${locale}` : `/events/${slug}`,
      ),
    enabled: Boolean(slug),
  });
}

// Edit an event definition via PATCH (ADR-031); the server regenerates translations when
// title/description change (ADR-022).
export function useUpdateNewhereEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: object }) =>
      apiFetch(`/events/${id}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.events });
      void qc.invalidateQueries({ queryKey: qk.newhereEvents });
      void qc.invalidateQueries({ queryKey: qk.partnerEvents });
    },
  });
}

export function useEventTranslations(eventId: string, enabled = true) {
  return useQuery({
    queryKey: [...qk.events, "translations", eventId],
    queryFn: () =>
      apiFetch<EventTranslations>(`/events/${eventId}/translations`),
    enabled,
  });
}

export function useSaveEventTranslation(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: EventTranslationUpdate) =>
      apiFetch<EventTranslations>(`/events/${eventId}/translations`, {
        method: "PUT",
        body: JSON.stringify(body),
      }),
    onSuccess: (data) => {
      qc.setQueryData([...qk.events, "translations", eventId], data);
      // The corrected text changes what members read → drop cached event detail.
      void qc.invalidateQueries({ queryKey: qk.events });
    },
  });
}

export type AdminEventOrder = Schemas["AdminEventOrder"];

export function useDeleteEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch(`/events/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.events });
      void qc.invalidateQueries({ queryKey: qk.newhereEvents });
      void qc.invalidateQueries({ queryKey: qk.partnerEvents });
    },
  });
}

// Duplicate into a draft (ADR-086). The title travels from the client so the "(copie)" suffix is
// written in the user's language rather than hardcoded French server-side.
export function useDuplicateEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, title }: { id: string; title?: string }) =>
      apiFetch<Schemas["EventDetail"]>(`/events/${id}/duplicate`, {
        method: "POST",
        body: JSON.stringify({ title: title ?? null }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.events });
      void qc.invalidateQueries({ queryKey: qk.newhereEvents });
      void qc.invalidateQueries({ queryKey: qk.partnerEvents });
    },
  });
}

export function useArchiveEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/events/${id}/archive`, { method: "POST" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.events });
      void qc.invalidateQueries({ queryKey: qk.newhereEvents });
      void qc.invalidateQueries({ queryKey: qk.partnerEvents });
    },
  });
}

// Paid/refunded orders of an event with Stripe references (admin refund list, ADR-073).
export function useEventOrders(eventId: string, enabled = true) {
  return useQuery({
    queryKey: [...qk.events, "orders", eventId],
    queryFn: () =>
      apiFetch<AdminEventOrder[]>(`/admin/events/${eventId}/orders`),
    enabled,
  });
}

// Refund one order for real, through the payment provider (ADR-088). Admin-only server-side.
export function useRefundOrder(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      reason,
      partnerCaused,
    }: {
      orderId: string;
      reason?: string;
      partnerCaused?: boolean; // NewHere keeps its fee on a partner sale (ADR-107)
    }) =>
      apiFetch<AdminEventOrder>(`/admin/orders/${orderId}/refund`, {
        method: "POST",
        body: JSON.stringify({
          reason: reason ?? null,
          partner_caused: partnerCaused ?? false,
        }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: [...qk.events, "orders", eventId],
      });
      void qc.invalidateQueries({ queryKey: qk.paymentSummary });
      void qc.invalidateQueries({ queryKey: qk.eventRevenue });
    },
  });
}

// Partner events awaiting NewHere review (ADR-072) — the admin moderation queue.
export function useEventsPendingReview() {
  return useQuery({
    queryKey: [...qk.events, "pending-review"],
    queryFn: () =>
      apiFetch<EventPage>(
        "/admin/events?origin=partner&status=pending_review&limit=100",
      ),
  });
}

export function useModerateEvent() {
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
      apiFetch(`/admin/events/${id}/${decision}`, {
        method: "POST",
        body: decision === "reject" ? JSON.stringify({ reason }) : undefined,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.events });
      void qc.invalidateQueries({ queryKey: qk.newhereEvents });
      void qc.invalidateQueries({ queryKey: qk.partnerEvents });
    },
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
      if (!occ)
        throw new Error(
          translate(standaloneLocale(), "event.form.noUpcomingDate"),
        );
      // Default opt-in to matching + visibility on register (user.md).
      await apiFetch(`/occurrences/${occ.id}/register`, {
        method: "POST",
        body: JSON.stringify({ match_opt_in: true }),
      });
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.registrations }),
  });
}

// Buy a paid-event ticket. Resolves the next occurrence from the slug, creates a checkout order,
// then either completes it locally (stub) or redirects to the hosted Stripe Checkout (real mode,
// the signed webhook then completes it) — see completeOrRedirect (ADR-008/058/066).
export function useBuyTicket() {
  const qc = useQueryClient();
  return useMutation({
    // A promo code is optional; the API validates it and 4xxs with a typed code when it is
    // invalid, expired or exhausted (ADR-025). The field simply never existed in the UI
    // (client feedback 2026-08-17).
    mutationFn: async ({
      slug,
      promoCode,
    }: {
      slug: string;
      promoCode?: string | null;
    }) => {
      const detail = await apiFetch<{ occurrences: { id: string }[] }>(
        `/events/${slug}`,
      );
      const occ = detail.occurrences[0];
      if (!occ)
        throw new Error(
          translate(standaloneLocale(), "event.form.noUpcomingDate"),
        );
      const checkout = await apiFetch<Schemas["CheckoutResponse"]>(
        `/occurrences/${occ.id}/checkout`,
        {
          method: "POST",
          body: JSON.stringify({
            match_opt_in: true,
            promo_code: promoCode || null,
          }),
        },
      );
      await completeOrRedirect(checkout, {
        kind: "order",
        id: String(checkout.order_id),
      });
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.registrations }),
  });
}

// Occurrence-keyed register/buy (event detail page, ADR-067): the caller picks a specific date
// instead of defaulting to the first upcoming one (useRegisterToEvent/useBuyTicket).
export function useRegisterToOccurrence() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (occurrenceId: string) =>
      apiFetch(`/occurrences/${occurrenceId}/register`, {
        method: "POST",
        body: JSON.stringify({ match_opt_in: true }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.registrations });
      void qc.invalidateQueries({ queryKey: qk.events });
    },
  });
}

export function useBuyOccurrenceTicket() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      occurrenceId,
      promoCode,
    }: {
      occurrenceId: string;
      promoCode?: string | null;
    }) => {
      const checkout = await apiFetch<Schemas["CheckoutResponse"]>(
        `/occurrences/${occurrenceId}/checkout`,
        {
          method: "POST",
          body: JSON.stringify({
            match_opt_in: true,
            promo_code: promoCode || null,
          }),
        },
      );
      await completeOrRedirect(checkout, {
        kind: "order",
        id: String(checkout.order_id),
      });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.registrations });
      void qc.invalidateQueries({ queryKey: qk.events });
    },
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
