import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { translate, type Locale } from "@/i18n";
import { standaloneLocale } from "@/i18n/standalone";
import { apiFetch } from "@/lib/api";
import type { Schemas } from "@/lib/api-schemas";

import { completeOrRedirect } from "./checkout";
import { qk } from "./keys";

// Generated from the backend Pydantic schemas (see api-schemas.ts). `locale` is narrowed to the
// app's Locale union (the backend types it as a plain string).
export type Me = Omit<Schemas["MeResponse"], "locale"> & { locale: Locale };

export function useMe(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: qk.me,
    queryFn: () => apiFetch<Me>("/me"),
    enabled: options?.enabled ?? true,
  });
}

export type Profile = Schemas["ProfileResponse"];
export type PublicUser = Schemas["PublicUserProfile"];

// Public profile of another member, for their show page (ADR-024).
export function usePublicUser(userId: string | null) {
  return useQuery({
    queryKey: ["user", userId],
    queryFn: () => apiFetch<PublicUser>(`/users/${userId}`),
    enabled: Boolean(userId),
  });
}

export function useProfile() {
  return useQuery({
    queryKey: qk.profile,
    queryFn: () => apiFetch<Profile>("/profile"),
  });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: object) =>
      apiFetch("/profile", { method: "PATCH", body: JSON.stringify(body) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.me });
      void qc.invalidateQueries({ queryKey: qk.profile });
      void qc.invalidateQueries({ queryKey: qk.events });
      void qc.invalidateQueries({ queryKey: qk.recommendations });
    },
  });
}

/** RGPD: download a full JSON export of the account's data (ADR-015/053). */
export function useExportAccount() {
  return useMutation({
    mutationFn: () => apiFetch<Record<string, unknown>>("/account/export"),
  });
}

/** RGPD: immediate account anonymization (ADR-015/053). Irreversible. */
export function useDeleteAccount() {
  return useMutation({
    mutationFn: () => apiFetch("/account/delete", { method: "POST" }),
  });
}

/** Upload a profile picture (presign → PUT to storage → save the URL on the profile). */
export function useUploadAvatar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      const contentType = file.type || "application/octet-stream";
      const presign = await apiFetch<{ upload_url: string; object_url: string }>(
        "/uploads/avatar-presign",
        {
          method: "POST",
          body: JSON.stringify({
            filename: file.name,
            content_type: contentType,
          }),
        },
      );
      const put = await fetch(presign.upload_url, {
        method: "PUT",
        body: file,
        headers: { "Content-Type": contentType },
      });
      if (!put.ok) throw new Error(translate(standaloneLocale(), "upload.failed"));
      await apiFetch("/profile", {
        method: "PATCH",
        body: JSON.stringify({ avatar_url: presign.object_url }),
      });
      return presign.object_url;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.me });
      void qc.invalidateQueries({ queryKey: qk.profile });
    },
  });
}

export function useSubscribe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      plan,
      promoCode,
    }: {
      plan: "monthly" | "semiannual";
      promoCode?: string | null;
    }) => {
      const checkout = await apiFetch<Schemas["CheckoutResponse"]>(
        "/billing/create-subscription-checkout",
        {
          method: "POST",
          body: JSON.stringify({ plan, promo_code: promoCode || null }),
        },
      );
      await completeOrRedirect(checkout, {
        kind: "subscription",
        id: String(checkout.subscription_id),
      });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.me });
      void qc.invalidateQueries({ queryKey: qk.events });
      void qc.invalidateQueries({ queryKey: qk.registrations });
      void qc.invalidateQueries({ queryKey: qk.recommendations });
      void qc.invalidateQueries({ queryKey: qk.accountSubscription });
    },
  });
}

export type SubscriptionStatus = Schemas["SubscriptionStatusResponse"];

/** Current subscription status for the account view (ADR-059). */
export function useSubscription() {
  return useQuery({
    queryKey: qk.accountSubscription,
    queryFn: () => apiFetch<SubscriptionStatus>("/account/subscription"),
  });
}

/** Whether the member is on Premium (ADR-090): only Premium unlocks member prices/discounts.
 * Staff/partners never are; while loading we assume free, so no one is shown a price they won't
 * be charged. */
export function useIsPremium(): boolean {
  return useSubscription().data?.tier === "premium";
}

/** Cancel at period end (ADR-059): keep access until the paid period ends, then no renewal. */
export function useCancelSubscription() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiFetch<SubscriptionStatus>("/account/cancel-subscription", {
        method: "POST",
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.accountSubscription });
      void qc.invalidateQueries({ queryKey: qk.me });
    },
  });
}

/**
 * Undo a scheduled cancellation while the paid period is still running (ADR-081).
 *
 * Without this, "I changed my mind" meant subscribing again — a second Stripe subscription on
 * top of the first, and two charges every period.
 */
export function useResumeSubscription() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiFetch<SubscriptionStatus>("/account/resume-subscription", {
        method: "POST",
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.accountSubscription });
      void qc.invalidateQueries({ queryKey: qk.me });
    },
  });
}
