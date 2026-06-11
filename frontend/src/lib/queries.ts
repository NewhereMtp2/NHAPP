// Server-state hooks (ADR-044). Thin wrappers over apiFetch via TanStack Query: cached,
// deduped by key, with mutations that invalidate precise keys (replacing manual reload()).

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";

// ---- types -----------------------------------------------------------------

export interface Me {
  id: string;
  email: string;
  display_name: string;
  city_id: string | null;
  roles: string[];
}
export interface Publisher {
  name: string;
  logo_url: string | null;
  website_url: string | null;
  is_first_party: boolean;
}
export interface EventSummary {
  id: string;
  slug: string;
  title: string;
  status: string;
  is_free: boolean;
  price_cents: number | null;
  next_occurrence_start: string | null;
  publisher: Publisher;
}
export interface PartnerCtx {
  id: string;
  name: string;
  city_id: string;
  organization_id: string;
  role: string;
}
export interface Category {
  slug: string;
  label: string;
}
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
  redeemed_by_me: boolean;
  redemption_count: number | null;
}
export interface MyRegistration {
  occurrence_id: string;
  event_id: string;
  event_slug: string;
  event_title: string;
  start_at: string;
  status: string;
  attendance_status: string;
}
export interface InvitationInfo {
  partner_name: string;
  email: string | null;
  role: string;
  status: string;
  expired: boolean;
}
export interface Participant {
  participant_id: string;
  display_name: string;
}
export interface MatchSummary {
  match_id: string;
  display_name: string;
  event_title: string;
  start_at: string;
  my_type: string;
  their_type: string;
}
export interface Reco {
  event_id: string;
  score: number;
  reason: string;
}
export interface Attendee {
  registration_id: string;
  name: string | null;
  email: string | null;
  attendance_status: string;
  checkin_method: string | null;
  checked_in_at: string | null;
}
export interface OccurrenceOption {
  id: string;
  start_at: string;
  registered_count: number;
}
export interface ManageOccurrence {
  occurrence_id: string;
  event_title: string;
  start_at: string;
  occurrences: OccurrenceOption[];
  checkin_code: string | null;
  checkin_url: string;
  qr_svg: string;
  registered_count: number;
  attended_count: number;
  attendees: Attendee[];
}

// ---- query keys ------------------------------------------------------------

export const qk = {
  me: ["me"] as const,
  events: ["events"] as const,
  offers: ["offers"] as const,
  categories: ["categories"] as const,
  partnerContext: ["partner", "context"] as const,
  partnerEvents: ["partner", "events"] as const,
  partnerOffers: ["partner", "offers"] as const,
  adminScraped: ["admin", "scraped"] as const,
  adminCities: ["admin", "cities"] as const,
  adminPartners: ["admin", "partners"] as const,
  registrations: ["registrations"] as const,
  matches: ["matches"] as const,
  recommendations: ["recommendations"] as const,
  occurrenceManage: (id: string) => ["occurrence", "manage", id] as const,
  participants: (id: string) => ["occurrence", "participants", id] as const,
  invitation: (token: string) => ["invitation", token] as const,
};

// ---- queries ---------------------------------------------------------------

export function useMe() {
  return useQuery({ queryKey: qk.me, queryFn: () => apiFetch<Me>("/me") });
}

export function useEvents() {
  // Member surface: published only — even for staff (admins see drafts via the admin surfaces,
  // not the consumer dashboard). Avoids offering "register" on a draft (→ 404).
  return useQuery({
    queryKey: qk.events,
    queryFn: () => apiFetch<EventSummary[]>("/events?status=published"),
  });
}

export function useOffers() {
  // Member surface: the API already returns published, in-window, city-scoped offers.
  return useQuery({
    queryKey: qk.offers,
    queryFn: () => apiFetch<OfferSummary[]>("/offers"),
  });
}

export function useMyRegistrations() {
  return useQuery({
    queryKey: qk.registrations,
    queryFn: () => apiFetch<MyRegistration[]>("/me/registrations"),
  });
}

export function useRecommendations() {
  return useQuery({
    queryKey: qk.recommendations,
    queryFn: async () =>
      (await apiFetch<{ items: Reco[] }>("/recommendations/events")).items,
  });
}

export function useInvitation(token: string) {
  return useQuery({
    queryKey: qk.invitation(token),
    queryFn: () => apiFetch<InvitationInfo>(`/partner/invitations/${token}`),
    enabled: Boolean(token),
    retry: false,
  });
}

export function useOccurrenceManage(occurrenceId: string) {
  return useQuery({
    queryKey: qk.occurrenceManage(occurrenceId),
    queryFn: () =>
      apiFetch<ManageOccurrence>(`/occurrences/${occurrenceId}/manage`),
  });
}

// ---- mutations -------------------------------------------------------------

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: object) =>
      apiFetch("/profile", { method: "PATCH", body: JSON.stringify(body) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.me });
      void qc.invalidateQueries({ queryKey: qk.events });
      void qc.invalidateQueries({ queryKey: qk.recommendations });
    },
  });
}

export function useSubscribe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (plan: "monthly" | "semiannual") => {
      const checkout = await apiFetch<{ subscription_id: string }>(
        "/billing/create-subscription-checkout",
        { method: "POST", body: JSON.stringify({ plan }) },
      );
      await apiFetch("/dev/stripe/complete", {
        method: "POST",
        body: JSON.stringify({
          kind: "subscription",
          id: checkout.subscription_id,
        }),
      });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.me });
      void qc.invalidateQueries({ queryKey: qk.events });
      void qc.invalidateQueries({ queryKey: qk.registrations });
      void qc.invalidateQueries({ queryKey: qk.recommendations });
    },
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

export interface OfferCreateInput {
  partner_id: string;
  title: string;
  description?: string | null;
  offer_type: string;
  starts_at?: string | null;
  ends_at?: string | null;
  status: "draft" | "published";
}

export function useAdminScrapedEvents() {
  return useQuery({
    queryKey: qk.adminScraped,
    queryFn: () => apiFetch<ScrapedEvent[]>("/admin/scraped-events"),
  });
}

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

export function useCreateNewhereEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: object) =>
      apiFetch("/events", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.events }),
  });
}

export function useCreateNewhereOffer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: object) =>
      apiFetch("/offers", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.offers }),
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

export function useCategories() {
  return useQuery({
    queryKey: qk.categories,
    queryFn: () => apiFetch<Category[]>("/categories"),
  });
}

export function usePartnerContext() {
  return useQuery({
    queryKey: qk.partnerContext,
    queryFn: () => apiFetch<PartnerCtx[]>("/partner/context"),
  });
}

export function usePartnerEvents(enabled: boolean) {
  return useQuery({
    queryKey: qk.partnerEvents,
    queryFn: () => apiFetch<EventSummary[]>("/partner/events"),
    enabled,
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

export function useSelfCheckin() {
  return useMutation({
    mutationFn: ({
      occurrenceId,
      code,
    }: {
      occurrenceId: string;
      code: string;
    }) =>
      apiFetch(`/occurrences/${occurrenceId}/check-in`, {
        method: "POST",
        body: JSON.stringify({ checkin_code: code }),
      }),
  });
}

export function useParticipants(occurrenceId: string, enabled: boolean) {
  return useQuery({
    queryKey: qk.participants(occurrenceId),
    queryFn: () =>
      apiFetch<Participant[]>(`/occurrences/${occurrenceId}/participants`),
    enabled,
    retry: false,
  });
}

export function useMatches() {
  return useQuery({
    queryKey: qk.matches,
    queryFn: () => apiFetch<MatchSummary[]>("/matches"),
  });
}

export function useMatchIntent(occurrenceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      to_participant_id: string;
      relationship_type: string;
    }) =>
      apiFetch<{ matched: boolean; match_id: string | null }>(
        `/occurrences/${occurrenceId}/match-intents`,
        { method: "POST", body: JSON.stringify(body) },
      ),
    onSuccess: (res) => {
      if (res.matched) void qc.invalidateQueries({ queryKey: qk.matches });
    },
  });
}

export function useCancelRegistration() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (occurrenceId: string) =>
      apiFetch(`/occurrences/${occurrenceId}/cancel-registration`, {
        method: "POST",
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.registrations }),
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

export function useMarkAttendance(occurrenceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      registration_id: string;
      status: "attended" | "no_show";
    }) =>
      apiFetch(`/occurrences/${occurrenceId}/attendance`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
    onSuccess: () =>
      void qc.invalidateQueries({
        queryKey: qk.occurrenceManage(occurrenceId),
      }),
  });
}
