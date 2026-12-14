import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { translate } from "@/i18n";
import { standaloneLocale } from "@/i18n/standalone";
import { apiFetch } from "@/lib/api";
import type { Schemas } from "@/lib/api-schemas";

// Offer wizard (ADR-102): server-side drafts, writing aid, submit — partners and admins.

export type OfferDraft = Schemas["OfferDraftOut"];
export type WizardSettings = Schemas["WizardSettings"];
export type OfferDraftSubmitted = Schemas["OfferDraftSubmitted"];
export type Descriptions = Schemas["Descriptions"];

const draftsKey = (partnerId: string | null) =>
  ["offer-drafts", partnerId ?? "newhere"] as const;

function partnerQuery(partnerId: string | null) {
  return partnerId ? `?partner_id=${partnerId}` : "";
}

export function useWizardSettings(partnerId: string | null, enabled = true) {
  return useQuery({
    queryKey: ["offer-wizard", "settings", partnerId ?? "newhere"],
    queryFn: () =>
      apiFetch<WizardSettings>(
        `/offer-wizard/settings${partnerQuery(partnerId)}`,
      ),
    enabled,
  });
}

export function useOfferDrafts(partnerId: string | null, enabled = true) {
  return useQuery({
    queryKey: draftsKey(partnerId),
    queryFn: () =>
      apiFetch<OfferDraft[]>(`/offer-drafts${partnerQuery(partnerId)}`),
    enabled,
  });
}

export function useOfferDraft(id: string | null) {
  return useQuery({
    queryKey: ["offer-draft", id],
    queryFn: () => apiFetch<OfferDraft>(`/offer-drafts/${id}`),
    enabled: Boolean(id),
    staleTime: Infinity, // the wizard owns the state once loaded
  });
}

export function useCreateOfferDraft() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { partner_id: string | null; state: object }) =>
      apiFetch<OfferDraft>("/offer-drafts", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    onSuccess: (d) =>
      void qc.invalidateQueries({ queryKey: draftsKey(d.partner_id ?? null) }),
  });
}

/** Autosave: no invalidation, the wizard already holds the state it just sent. */
export function useSaveOfferDraft() {
  return useMutation({
    mutationFn: ({ id, state }: { id: string; state: object }) =>
      apiFetch<OfferDraft>(`/offer-drafts/${id}`, {
        method: "PUT",
        body: JSON.stringify({ state }),
      }),
  });
}

export function useDeleteOfferDraft() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/offer-drafts/${id}`, { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["offer-drafts"] }),
  });
}

export function useDuplicateOfferDraft() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<OfferDraft>(`/offer-drafts/${id}/duplicate`, { method: "POST" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["offer-drafts"] }),
  });
}

export function useSubmitOfferDraft() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<OfferDraftSubmitted>(`/offer-drafts/${id}/submit`, {
        method: "POST",
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["offer-drafts"] });
      void qc.invalidateQueries({ queryKey: ["events"] });
      void qc.invalidateQueries({ queryKey: ["offers"] });
      void qc.invalidateQueries({ queryKey: ["partner"] });
      void qc.invalidateQueries({ queryKey: ["admin"] });
    },
  });
}

export function useDescribeOffer() {
  return useMutation({
    mutationFn: (body: { kind: string; keywords: string }) =>
      apiFetch<Descriptions>("/offer-wizard/describe", {
        method: "POST",
        body: JSON.stringify(body),
      }),
  });
}

export function useTranslateOfferText() {
  return useMutation({
    mutationFn: (text: string) =>
      apiFetch<Descriptions>("/offer-wizard/translate", {
        method: "POST",
        body: JSON.stringify({ text }),
      }),
  });
}

/** Upload the draft's photo to storage; it is attached to the offer when the draft is
 * submitted, so a draft resumed on another device keeps it. */
export function useUploadDraftPhoto() {
  return useMutation({
    mutationFn: async ({
      file,
      entityType,
    }: {
      file: File;
      entityType: "event" | "offer";
    }) => {
      const contentType = file.type || "application/octet-stream";
      const presign = await apiFetch<{
        upload_url: string;
        object_url: string;
      }>("/uploads/presign", {
        method: "POST",
        body: JSON.stringify({
          entity_type: entityType,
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
      return presign.object_url;
    },
  });
}
