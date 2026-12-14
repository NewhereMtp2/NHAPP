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

export function useAdminReports(status?: "open" | "reviewed") {
  return useQuery({
    queryKey: qk.adminReports(status ?? "all"),
    queryFn: () =>
      apiFetch<AdminReport[]>(
        `/admin/reports${status ? `?status=${status}` : ""}`,
      ),
  });
}

/**
 * Close a report with an outcome (ADR-079).
 *
 * The queue used to be read-only — a moderator could see a signalement and do nothing about it,
 * on a product that offers a "Romantique" mode to people who just arrived in a city.
 */
export function useResolveReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      action,
      note,
    }: {
      id: string;
      action: "dismiss" | "warn" | "suspend";
      note?: string | null;
    }) =>
      apiFetch<AdminReport>(`/admin/reports/${id}/resolve`, {
        method: "POST",
        body: JSON.stringify({ action, note: note || null }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin", "reports"] });
      void qc.invalidateQueries({ queryKey: ["admin", "users"] });
      void qc.invalidateQueries({ queryKey: qk.adminDashboard });
    },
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

/** Remove a partner from the platform (ADR-101). */
export function useRemovePartner() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (partnerId: string) =>
      apiFetch<{ mode: "deleted" | "archived" }>(
        `/admin/partners/${partnerId}`,
        { method: "DELETE" },
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.adminPartners });
      void qc.invalidateQueries({ queryKey: ["events"] });
      void qc.invalidateQueries({ queryKey: ["offers"] });
    },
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
