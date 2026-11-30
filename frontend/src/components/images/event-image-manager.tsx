import {
  ArrowLeft,
  ArrowRight,
  ImagePlus,
  Loader2,
  Star,
  X,
} from "lucide-react";
import { useRef } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import {
  useDeleteImage,
  useReorderImages,
  useSetImageCover,
  useUploadImage,
} from "@/lib/queries";

interface Img {
  id: string;
  url: string;
  is_cover: boolean;
}

/**
 * A gallery editor for an event or an offer: upload several at once, pick the cover, reorder.
 *
 * Cover and order used to be decided by upload order alone, with no way to change either
 * afterwards — a partner who uploaded the wrong photo first had to delete everything and start
 * over (client feedback 2026-08-17, ADR-085).
 */
export function EventImageManager({
  entityId,
  entityType = "event",
  images,
}: {
  entityId: string;
  entityType?: "event" | "offer";
  images: Img[];
}) {
  const { t } = useTranslation();
  const upload = useUploadImage();
  const del = useDeleteImage();
  const setCover = useSetImageCover();
  const reorder = useReorderImages();
  const inputRef = useRef<HTMLInputElement>(null);
  const hasCover = images.some((i) => i.is_cover);
  const busy =
    upload.isPending ||
    del.isPending ||
    setCover.isPending ||
    reorder.isPending;

  function onFiles(files: FileList) {
    Array.from(files).forEach((file, i) => {
      upload.mutate(
        {
          entityType,
          entityId,
          file,
          isCover: !hasCover && i === 0, // first image becomes the cover when none exists
        },
        { onError: (e) => toast.error(errorMessage(e)) },
      );
    });
  }

  /** Move an image one slot left or right and persist the whole order. */
  function move(index: number, delta: number) {
    const next = [...images];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    reorder.mutate(
      { entityType, entityId, imageIds: next.map((i) => i.id) },
      { onError: (e) => toast.error(errorMessage(e)) },
    );
  }

  return (
    <div className="space-y-2">
      <Label>{t("field.image")}</Label>
      <div className="flex flex-wrap gap-2">
        {images.map((img, index) => (
          <div key={img.id} className="space-y-1">
            <div className="group relative size-20 overflow-hidden rounded-md border">
              <img
                src={img.url}
                alt=""
                className="h-full w-full object-cover"
                loading="lazy"
              />
              {img.is_cover && (
                <span className="absolute inset-x-0 bottom-0 bg-foreground/70 text-center text-[10px] text-background">
                  {t("images.cover")}
                </span>
              )}
              <button
                type="button"
                aria-label={t("action.delete")}
                disabled={busy}
                onClick={() =>
                  del.mutate(
                    { imageId: img.id, entityType },
                    { onError: (e) => toast.error(errorMessage(e)) },
                  )
                }
                className="absolute right-0 top-0 rounded-bl-md bg-foreground/70 p-0.5 text-background opacity-0 transition group-hover:opacity-100"
              >
                <X className="size-3.5" />
              </button>
            </div>
            <div className="flex items-center justify-center gap-0.5">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-6 px-1"
                disabled={busy || index === 0}
                aria-label={t("images.moveLeft")}
                onClick={() => move(index, -1)}
              >
                <ArrowLeft className="size-3.5" />
              </Button>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-6 px-1"
                    disabled={busy || img.is_cover}
                    aria-label={t("images.setCover")}
                    onClick={() =>
                      setCover.mutate(
                        { imageId: img.id, entityType },
                        { onError: (e) => toast.error(errorMessage(e)) },
                      )
                    }
                  >
                    <Star
                      className={`size-3.5 ${img.is_cover ? "fill-brand text-brand" : ""}`}
                    />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{t("images.setCover")}</TooltipContent>
              </Tooltip>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-6 px-1"
                disabled={busy || index === images.length - 1}
                aria-label={t("images.moveRight")}
                onClick={() => move(index, 1)}
              >
                <ArrowRight className="size-3.5" />
              </Button>
            </div>
          </div>
        ))}

        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="flex size-20 items-center justify-center rounded-md border border-dashed text-muted-foreground transition hover:bg-secondary"
          aria-label={t("upload.choose")}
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
            if (e.target.files) onFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>
      <p className="text-xs text-muted-foreground">{t("images.hint")}</p>
    </div>
  );
}
