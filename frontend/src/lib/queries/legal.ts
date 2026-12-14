import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { translate } from "@/i18n";
import { standaloneLocale } from "@/i18n/standalone";
import { apiDownload, apiFetch } from "@/lib/api";
import type { Schemas } from "@/lib/api-schemas";

import { qk } from "./keys";

// Versioned legal documents, partner PDFs and data exports (ADR-103).

export type LegalDocument = Schemas["LegalDocumentOut"];
export type LegalVersionAdmin = Schemas["LegalVersionAdmin"];
export type PartnerDocument = Schemas["PartnerDocumentOut"];

export function useCurrentLegal() {
  return useQuery({
    queryKey: ["legal", "current"],
    queryFn: () => apiFetch<LegalDocument[]>("/public/legal"),
    staleTime: 60 * 60 * 1000,
  });
}

export function useAcceptLegal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (documentIds: string[]) =>
      apiFetch("/legal/accept", {
        method: "POST",
        body: JSON.stringify({ document_ids: documentIds }),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.me }),
  });
}

export function useAdminLegal() {
  return useQuery({
    queryKey: ["admin", "legal"],
    queryFn: () => apiFetch<LegalVersionAdmin[]>("/admin/legal"),
  });
}

export function usePublishLegal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      kind: string;
      title: string;
      url: string;
      summary: string | null;
      requires_reacceptance: boolean;
    }) =>
      apiFetch<LegalDocument>("/admin/legal", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin", "legal"] });
      void qc.invalidateQueries({ queryKey: ["legal"] });
    },
  });
}

const docsKey = (partnerId: string, target?: string) =>
  ["partner-documents", partnerId, target ?? "default"] as const;

export function usePartnerDocuments(
  partnerId: string,
  target?: { eventId?: string; offerId?: string },
) {
  const qs = new URLSearchParams({ partner_id: partnerId });
  if (target?.eventId) qs.set("event_id", target.eventId);
  if (target?.offerId) qs.set("offer_id", target.offerId);
  return useQuery({
    queryKey: docsKey(partnerId, target?.eventId ?? target?.offerId),
    queryFn: () =>
      apiFetch<PartnerDocument[]>(`/partner/documents?${qs.toString()}`),
  });
}

/** Upload a PDF to storage, then register it as a partner document. */
export function useAddPartnerDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      partnerId,
      eventId,
      offerId,
      kind,
      title,
      file,
    }: {
      partnerId: string;
      eventId?: string;
      offerId?: string;
      kind: string;
      title: string;
      file: File;
    }) => {
      const presign = await apiFetch<{
        upload_url: string;
        object_url: string;
      }>("/uploads/presign", {
        method: "POST",
        body: JSON.stringify({
          entity_type: "document",
          filename: file.name,
          content_type: "application/pdf",
        }),
      });
      const put = await fetch(presign.upload_url, {
        method: "PUT",
        body: file,
        headers: { "Content-Type": "application/pdf" },
      });
      if (!put.ok)
        throw new Error(translate(standaloneLocale(), "upload.failed"));
      return apiFetch<PartnerDocument>("/partner/documents", {
        method: "POST",
        body: JSON.stringify({
          partner_id: partnerId,
          event_id: eventId ?? null,
          offer_id: offerId ?? null,
          kind,
          title,
          url: presign.object_url,
        }),
      });
    },
    onSuccess: () =>
      void qc.invalidateQueries({ queryKey: ["partner-documents"] }),
  });
}

export function useDeletePartnerDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/partner/documents/${id}`, { method: "DELETE" }),
    onSuccess: () =>
      void qc.invalidateQueries({ queryKey: ["partner-documents"] }),
  });
}

/** Upload a legal PDF (admin) and return its public URL. */
export function useUploadLegalPdf() {
  return useMutation({
    mutationFn: async (file: File) => {
      const presign = await apiFetch<{
        upload_url: string;
        object_url: string;
      }>("/uploads/presign", {
        method: "POST",
        body: JSON.stringify({
          entity_type: "legal",
          filename: file.name,
          content_type: "application/pdf",
        }),
      });
      const put = await fetch(presign.upload_url, {
        method: "PUT",
        body: file,
        headers: { "Content-Type": "application/pdf" },
      });
      if (!put.ok)
        throw new Error(translate(standaloneLocale(), "upload.failed"));
      return presign.object_url;
    },
  });
}

export function useExport() {
  return useMutation({
    mutationFn: ({
      dataset,
      format,
      partnerId,
    }: {
      dataset: string;
      format: "csv" | "pdf";
      partnerId?: string;
    }) => {
      const qs = new URLSearchParams({ format });
      if (partnerId) qs.set("partner_id", partnerId);
      return apiDownload(`/exports/${dataset}?${qs.toString()}`);
    },
  });
}
