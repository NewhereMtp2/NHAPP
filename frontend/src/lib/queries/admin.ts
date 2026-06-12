import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";

import { qk } from "./keys";

export interface AdminCity {
  id: string;
  slug: string;
  name: string;
}
export interface ScrapedEvent {
  id: string;
  raw_title: string;
  review_status: string;
  duplicate_status: string;
  similarity_score: number | null;
}
export interface PartnerMember {
  email: string;
  display_name: string;
  role: string;
  joined_at: string;
}
export interface AdminPartner {
  id: string;
  name: string;
  city_id: string;
  status: string;
  members: PartnerMember[];
  pending_invites: number;
}
export interface Invite {
  url: string;
  email: string | null;
  emailed: boolean;
}
export interface AdminReport {
  id: string;
  reporter_email: string;
  reported_email: string;
  reason: string;
  details: string | null;
  status: string;
  created_at: string;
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

export function useAdminPartners() {
  return useQuery({
    queryKey: qk.adminPartners,
    queryFn: () => apiFetch<AdminPartner[]>("/admin/partners"),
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
