import { useMutation, useQueryClient } from "@tanstack/react-query";

import { translate } from "@/i18n";
import { standaloneLocale } from "@/i18n/standalone";
import { apiFetch } from "@/lib/api";

import { qk } from "./keys";

export interface UploadImageInput {
  entityType: "event" | "offer";
  entityId: string;
  file: File;
  isCover?: boolean;
}

// Direct-to-storage upload (ADR-039): presign → PUT the file to storage → persist the URL as an
// images row. The PUT is a raw fetch (cross-origin to MinIO/S3, no auth header).
export function useUploadImage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      entityType,
      entityId,
      file,
      isCover,
    }: UploadImageInput) => {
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
      if (!put.ok) throw new Error(translate(standaloneLocale(), "upload.failed"));
      return apiFetch("/images", {
        method: "POST",
        body: JSON.stringify({
          entity_type: entityType,
          entity_id: entityId,
          url: presign.object_url,
          is_cover: isCover ?? false,
        }),
      });
    },
    onSuccess: (_data, { entityType }) => {
      if (entityType === "event") {
        void qc.invalidateQueries({ queryKey: qk.events });
        void qc.invalidateQueries({ queryKey: qk.partnerEvents });
        void qc.invalidateQueries({ queryKey: qk.newhereEvents });
      } else {
        void qc.invalidateQueries({ queryKey: qk.offers });
        void qc.invalidateQueries({ queryKey: qk.partnerOffers });
        void qc.invalidateQueries({ queryKey: qk.newhereOffers });
      }
    },
  });
}

// Remove an attached image (event/offer gallery). Invalidates the event detail caches.
export function useDeleteImage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (imageId: string) =>
      apiFetch(`/images/${imageId}`, { method: "DELETE" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.events });
      void qc.invalidateQueries({ queryKey: qk.partnerEvents });
      void qc.invalidateQueries({ queryKey: qk.newhereEvents });
    },
  });
}
