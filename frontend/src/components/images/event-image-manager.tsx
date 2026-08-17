import { ImagePlus, Loader2, X } from "lucide-react";
import { useRef } from "react";
import { toast } from "sonner";

import { Label } from "@/components/ui/label";
import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import { useDeleteImage, useUploadImage } from "@/lib/queries";

interface Img {
  id: string;
  url: string;
  is_cover: boolean;
}

// Manage an event's gallery (event.md): upload several images at once + delete; the first image
// of an event with no cover becomes the cover.
export function EventImageManager({
  entityId,
  images,
}: {
  entityId: string;
  images: Img[];
}) {
  const { t } = useTranslation();
  const upload = useUploadImage();
  const del = useDeleteImage();
  const inputRef = useRef<HTMLInputElement>(null);
  const hasCover = images.some((i) => i.is_cover);

  function onFiles(files: FileList) {
    Array.from(files).forEach((file, i) => {
      upload.mutate(
        {
          entityType: "event",
          entityId,
          file,
          isCover: !hasCover && i === 0, // first image becomes the cover when none exists
        },
        { onError: (e) => toast.error(errorMessage(e)) },
      );
    });
  }

  return (
    <div className="space-y-2">
      <Label>Images</Label>
      <div className="flex flex-wrap gap-2">
        {images.map((img) => (
          <div
            key={img.id}
            className="group relative size-16 overflow-hidden rounded-md border"
          >
            <img src={img.url} alt="" className="h-full w-full object-cover" />
            {img.is_cover && (
              <span className="absolute inset-x-0 bottom-0 bg-foreground/70 text-center text-[10px] text-background">
                cover
              </span>
            )}
            <button
              type="button"
              aria-label="Supprimer l'image"
              onClick={() => del.mutate(img.id)}
              className="absolute right-0.5 top-0.5 rounded-full bg-foreground/70 p-0.5 text-background opacity-0 transition group-hover:opacity-100"
            >
              <X className="size-3" />
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={upload.isPending}
          className="flex size-16 items-center justify-center rounded-md border border-dashed text-muted-foreground hover:bg-secondary"
          aria-label="Ajouter des images"
        >
          {upload.isPending ? (
            <Loader2 className="size-5 animate-spin" />
          ) : (
            <ImagePlus className="size-5" />
          )}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) onFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        {t("images.hint")}
      </p>
    </div>
  );
}
