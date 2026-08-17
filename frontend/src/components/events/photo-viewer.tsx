import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { useTranslation } from "@/i18n";

interface Img {
  id: string;
  url: string;
}

/** A clean fullscreen image viewer with prev/next, opened from a thumbnail strip (event.md). */
export function PhotoViewer({
  images,
  openIndex,
  onClose,
}: {
  images: Img[];
  openIndex: number | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(openIndex ?? 0);

  useEffect(() => {
    if (openIndex != null) setIndex(openIndex);
  }, [openIndex]);

  const open = openIndex != null && images.length > 0;
  const count = images.length;
  const go = (delta: number) => setIndex((i) => (i + delta + count) % count);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl border-none bg-transparent p-0 shadow-none">
        <DialogTitle className="sr-only">
          {t("event.detail.viewPhoto", { n: index + 1 })}
        </DialogTitle>
        {open && (
          <div className="relative">
            <img
              src={images[index].url}
              alt={`Photo ${index + 1}`}
              className="max-h-[80vh] w-full rounded-xl object-contain"
            />
            {count > 1 && (
              <>
                <Button
                  size="icon"
                  variant="secondary"
                  aria-label={t("photo.previous")}
                  className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full"
                  onClick={() => go(-1)}
                >
                  <ChevronLeft className="size-5" />
                </Button>
                <Button
                  size="icon"
                  variant="secondary"
                  aria-label={t("photo.next")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full"
                  onClick={() => go(1)}
                >
                  <ChevronRight className="size-5" />
                </Button>
                <span className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-foreground/70 px-2.5 py-0.5 font-mono text-xs text-background">
                  {index + 1} / {count}
                </span>
              </>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
