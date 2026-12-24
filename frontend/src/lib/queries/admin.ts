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

export type AdminPartnerPage = Schemas["PartnerAdminPage"];
export type PartnerHistoryEntry = Schemas["PartnerHistoryEntry"];
export type PartnerAdminCreated = Schemas["PartnerAdminCreated"];

export interface AdminPartnerFilters {
  q?: string;
  status?: string;
  type?: string;
  periodDays?: number;
  sort?: string;
  desc?: boolean;
  page?: number;
}

/** « Tous les partenaires » (ADR-111): server-side search, filters, sort and pagination. */
export function useAdminPartners(filters: AdminPartnerFilters = {}) {
  const params = new URLSearchParams();
  if (filters.q?.trim()) params.set("q", filters.q.trim());
  if (filters.status) params.set("status", filters.status);
  if (filters.type) params.set("type", filters.type);
  if (filters.periodDays) params.set("period_days", String(filters.periodDays));
  if (filters.sort) params.set("sort", filters.sort);
  if (filters.desc) params.set("desc", "true");
  if (filters.page && filters.page > 1)
    params.set("page", String(filters.page));
  const qs = params.toString();
  return useQuery({
    queryKey: [...qk.adminPartners, qs],
    queryFn: () =>
      apiFetch<AdminPartnerPage>(
        qs ? `/admin/partners?${qs}` : "/admin/partners",
      ),
  });
}

export function useAdminPartner(id: string | null) {
  return useQuery({
    queryKey: [...qk.adminPartners, "one", id],
    queryFn: () => apiFetch<AdminPartner>(`/admin/partners/${id}`),
    enabled: id !== null,
  });
}

export function usePartnerInvitations(id: string | null) {
  return useQuery({
    queryKey: [...qk.adminPartners, "invitations", id],
    queryFn: () => apiFetch<Invite[]>(`/admin/partners/${id}/invitations`),
    enabled: id !== null,
  });
}

export function usePartnerHistory(id: string | null) {
  return useQuery({
    queryKey: [...qk.adminPartners, "history", id],
    queryFn: () =>
      apiFetch<PartnerHistoryEntry[]>(`/admin/partners/${id}/history`),
    enabled: id !== null,
  });
}

/** The code shown before sending the invitation (indicative, fixed at creation). */
export function fetchPartnerCodePreview(name: string) {
  return apiFetch<Schemas["PartnerCodePreview"]>(
    `/admin/partners/code-preview?name=${encodeURIComponent(name)}`,
  );
}

function useInvalidatePartners() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: qk.adminPartners });
    void qc.invalidateQueries({ queryKey: ["events"] });
    void qc.invalidateQueries({ queryKey: ["offers"] });
  };
}

/** « Inviter un partenaire »: name, type, optional email (no email → a link to copy). */
export function useOnboardPartner() {
  const invalidate = useInvalidatePartners();
  return useMutation({
    mutationFn: (body: Schemas["PartnerAdminCreate"]) =>
      apiFetch<PartnerAdminCreated>("/admin/partners/onboard", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    onSuccess: invalidate,
  });
}

/** Suspend, reactivate or archive (ADR-111). None of them cancels a ticket. */
export function usePartnerStatusAction() {
  const invalidate = useInvalidatePartners();
  return useMutation({
    mutationFn: ({
      id,
      action,
      reason,
    }: {
      id: string;
      action: "suspend" | "reactivate" | "archive";
      reason?: string | null;
    }) =>
      apiFetch<AdminPartner>(`/admin/partners/${id}/${action}`, {
        method: "POST",
        body:
          action === "reactivate"
            ? undefined
            : JSON.stringify({ reason: reason || null }),
      }),
    onSuccess: invalidate,
  });
}

/** Hard delete — refused by the server (409) for any partner with history. */
export function useDeletePartner() {
  const invalidate = useInvalidatePartners();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/admin/partners/${id}`, { method: "DELETE" }),
    onSuccess: invalidate,
  });
}

export function useSetPartnerType() {
  const invalidate = useInvalidatePartners();
  return useMutation({
    mutationFn: ({ id, type }: { id: string; type: string }) =>
      apiFetch<AdminPartner>(`/admin/partners/${id}/type`, {
        method: "PUT",
        body: JSON.stringify({ type }),
      }),
    onSuccess: invalidate,
  });
}

export function useSetPartnerVerified() {
  const invalidate = useInvalidatePartners();
  return useMutation({
    mutationFn: ({ id, verified }: { id: string; verified: boolean }) =>
      apiFetch<AdminPartner>(`/admin/partners/${id}/verified`, {
        method: "PUT",
        body: JSON.stringify({ verified }),
      }),
    onSuccess: invalidate,
  });
}

export function useInvitationAction() {
  const invalidate = useInvalidatePartners();
  return useMutation({
    mutationFn: ({
      partnerId,
      invitationId,
      action,
    }: {
      partnerId: string;
      invitationId: string;
      action: "remind" | "cancel";
    }) =>
      apiFetch<Invite>(
        `/admin/partners/${partnerId}/invitations/${invitationId}/${action}`,
        { method: "POST" },
      ),
    onSuccess: invalidate,
  });
}

export function useRemindStaleInvitations() {
  const invalidate = useInvalidatePartners();
  return useMutation({
    mutationFn: () =>
      apiFetch<Schemas["RemindAllResult"]>(
        "/admin/partner-invitations/remind-stale",
        {
          method: "POST",
        },
      ),
    onSuccess: invalidate,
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
