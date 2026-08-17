import { useRef } from "react";

import { Button } from "@/components/ui/button";
import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import { useUploadImage } from "@/lib/queries";

// Attach a cover image to an event/offer: presign → PUT to storage → persist the URL (ADR-039).
export function ImageUpload({
  entityType,
  entityId,
}: {
  entityType: "event" | "offer";
  entityId: string;
}) {
  const { t } = useTranslation();
  const upload = useUploadImage();
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <span className="inline-flex items-center gap-2">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file)
            upload.mutate({ entityType, entityId, file, isCover: true });
          e.target.value = "";
        }}
      />
      <Button
        size="sm"
        variant="ghost"
        disabled={upload.isPending}
        onClick={() => inputRef.current?.click()}
      >
        {upload.isPending
          ? t("upload.uploading")
          : upload.isSuccess
            ? `${t("field.image")} ✓`
            : t("field.image")}
      </Button>
      {upload.error && (
        <span className="text-xs text-destructive">
          {errorMessage(upload.error)}
        </span>
      )}
    </span>
  );
}
