import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";
import type { Schemas } from "@/lib/api-schemas";

import { qk } from "./keys";

export type AdminCity = Schemas["CityOption"];
export type ScrapedEvent = Schemas["ScrapedEventResponse"];
export type PartnerMember = Schemas["PartnerMember"];
export type AdminPartner = Schemas["PartnerAdminView"];
export type Invite = Schemas["PartnerInviteResponse"];
export type AdminReport = Schemas["AdminReport"];

// Create a NewHere promo code (ADR-025). For an event-scoped ticket coupon, pass
// kind="event_payment" + event_id (backoffice.md).
export function useCreateAdminPromo() {
  return useMutation({
    mutationFn: (body: Schemas["PromoCreate"]) =>
      apiFetch<Schemas["PromoResponse"]>("/admin/promos", {
        method: "POST",
        body: JSON.stringify(body),
      }),
  });
}

export function useAdminScrapedEvents() {
  return useQuery({
    queryKey: qk.adminScraped,
    queryFn: () => apiFetch<ScrapedEvent[]>("/admin/scraped-events"),
  });
}

// Kept for the deferred admin multi-city switcher (ADR-057). Unused at single-city launch:
// the city is resolved server-side and hidden from the UI.
export function useAdminCities() {
  return useQuery({
    queryKey: qk.adminCities,
    queryFn: () => apiFetch<AdminCity[]>("/admin/cities"),
  });
}

export function useAdminPartners(q?: string) {
  const query = q?.trim() ?? "";
  return useQuery({
    queryKey: [...qk.adminPartners, query],
    queryFn: () =>
      apiFetch<AdminPartner[]>(
        query
          ? `/admin/partners?q=${encodeURIComponent(query)}`
          : "/admin/partners",
      ),
  });
}

export function useAdminReports() {
  return useQuery({
    queryKey: ["admin", "reports"],
    queryFn: () => apiFetch<AdminReport[]>("/admin/reports"),
  });
}

export function useReviewScrapedEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      action,
    }: {
      id: string;
      action: "approve" | "reject";
    }) => apiFetch(`/admin/scraped-events/${id}/${action}`, { method: "POST" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.adminScraped }),
  });
}

export function useCreatePartner() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: object) =>
      apiFetch("/admin/partners", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.adminPartners }),
  });
}

export function useInvitePartner() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      partnerId,
      email,
    }: {
      partnerId: string;
      email: string | null;
    }) =>
      apiFetch<Invite>(`/admin/partners/${partnerId}/invite`, {
        method: "POST",
        body: JSON.stringify({ email: email || null }),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.adminPartners }),
  });
}
