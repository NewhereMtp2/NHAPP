import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { translate } from "@/i18n";
import { standaloneLocale } from "@/i18n/standalone";
import { apiFetch } from "@/lib/api";
import type { Schemas } from "@/lib/api-schemas";

import { qk } from "./keys";

export type PartnerCtx = Schemas["PartnerContext"];

export function usePartnerContext() {
  return useQuery({
    queryKey: qk.partnerContext,
    queryFn: () => apiFetch<PartnerCtx[]>("/partner/context"),
  });
}

export type PublicPartner = Schemas["PartnerResponse"];

// Public partner profile (any member), for the partner show page (ADR-048).
export function usePublicPartner(partnerId: string | null) {
  return useQuery({
    queryKey: [...qk.partnerContext, "public", partnerId],
    queryFn: () => apiFetch<PublicPartner>(`/partners/${partnerId}`),
    enabled: Boolean(partnerId),
  });
}

// The NewHere first-party brand identity, for its publisher page.
export function useBrand() {
  return useQuery({
    queryKey: ["brand"],
    queryFn: () => apiFetch<Schemas["PublisherInfo"]>("/brand"),
  });
}

export type PartnerProfile = Schemas["PartnerProfile"];

export function usePartnerProfile(partnerId: string | null) {
  return useQuery({
    queryKey: [...qk.partnerContext, "profile", partnerId],
    queryFn: () => apiFetch<PartnerProfile>(`/partner/profile/${partnerId}`),
    enabled: Boolean(partnerId),
  });
}

export function useUpdatePartnerProfile(partnerId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Schemas["PartnerProfileUpdate"]) =>
      apiFetch<PartnerProfile>(`/partner/profile/${partnerId}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.partnerContext });
    },
  });
}

// Upload a partner logo (presign → PUT → save logo_url on the profile).
export function useUploadPartnerLogo(partnerId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      const contentType = file.type || "application/octet-stream";
      const presign = await apiFetch<{
        upload_url: string;
        object_url: string;
      }>("/uploads/presign", {
        method: "POST",
        body: JSON.stringify({
          entity_type: "partner",
          filename: file.name,
          content_type: contentType,
        }),
      });
      const put = await fetch(presign.upload_url, {
        method: "PUT",
        body: file,
        headers: { "Content-Type": contentType },
      });
      if (!put.ok)
        throw new Error(translate(standaloneLocale(), "upload.failed"));
      await apiFetch(`/partner/profile/${partnerId}`, {
        method: "PATCH",
        body: JSON.stringify({ logo_url: presign.object_url }),
      });
      return presign.object_url;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.partnerContext }),
  });
}

export type PartnerPromo = Schemas["PromoResponse"];

// Subscription discount coupons the partner owns (ADR-025, partner.md).
export function usePartnerPromos() {
  return useQuery({
    queryKey: qk.partnerPromos,
    queryFn: () => apiFetch<PartnerPromo[]>("/partner/promo-codes"),
  });
}

export function useCreatePartnerPromo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Schemas["PartnerPromoCreate"]) =>
      apiFetch<PartnerPromo>("/partner/promo-codes", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.partnerPromos }),
  });
}

// Stripe Connect (ADR-105): the partner's account status and onboarding.
export type PartnerPayments = Schemas["PartnerPayments"];

export function usePartnerPayments(partnerId: string) {
  return useQuery({
    queryKey: ["partner", "payments", partnerId],
    queryFn: () => apiFetch<PartnerPayments>(`/partner/payments/${partnerId}`),
  });
}

// NewHere's monthly commission invoices and credit notes for the partner (ADR-109).
export function usePartnerInvoices(partnerId: string) {
  return useQuery({
    queryKey: ["partner", "payments", partnerId, "invoices"],
    queryFn: () =>
      apiFetch<Schemas["PartnerInvoiceItem"][]>(
        `/partner/payments/${partnerId}/invoices`,
      ),
  });
}

// Payouts of the partner's sales to its bank, 7 days after each date (ADR-108).
export function usePartnerPayouts(partnerId: string) {
  return useQuery({
    queryKey: ["partner", "payments", partnerId, "payouts"],
    queryFn: () =>
      apiFetch<Schemas["PartnerPayoutItem"][]>(
        `/partner/payments/${partnerId}/payouts`,
      ),
  });
}

export function useStartStripeOnboarding(partnerId: string) {
  return useMutation({
    mutationFn: () =>
      apiFetch<Schemas["OnboardingLink"]>(
        `/partner/payments/${partnerId}/onboarding`,
        { method: "POST" },
      ),
  });
}

export function useRefreshPartnerPayments(partnerId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiFetch<PartnerPayments>(`/partner/payments/${partnerId}/refresh`, {
        method: "POST",
      }),
    onSuccess: (data) =>
      qc.setQueryData(["partner", "payments", partnerId], data),
  });
}
