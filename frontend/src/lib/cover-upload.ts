// Two-step save (write the entity, then attach its images) shared by the admin/partner
// create + edit dialogs. The order is the point: the images are a *second* call, so once the
// entity is written the form must close even if that call fails — otherwise a failed upload
// traps the user in a dialog whose only obvious move (submit again) creates a duplicate.

import { toast } from "sonner";

import { translate } from "@/i18n";
import { standaloneLocale } from "@/i18n/standalone";
import { errorMessage } from "@/lib/errors";

export async function saveThenUploadImages(opts: {
  /** Writes the entity; resolves with its id. */
  save: () => Promise<{ id: string }>;
  /** Every picked file, in order. The first becomes the cover (ADR-085). */
  imageFiles: File[] | null | undefined;
  /** Attaches one image to the just-written entity. */
  upload: (entityId: string, file: File, isCover: boolean) => Promise<unknown>;
  /** Reset the form and close the dialog; runs as soon as the entity exists. */
  onSaved: () => void;
  savedMessage: string;
}): Promise<void> {
  let entity: { id: string };
  try {
    entity = await opts.save();
  } catch (e) {
    // Nothing was written — keep the form open so the input isn't lost.
    toast.error(errorMessage(e));
    return;
  }

  opts.onSaved();

  const files = opts.imageFiles ?? [];
  if (files.length === 0) {
    toast.success(opts.savedMessage);
    return;
  }
  try {
    // Sequential on purpose: the cover must land first, and parallel presign+PUT bursts get
    // throttled by object storage far more often than they save a user any time.
    for (const [index, file] of files.entries()) {
      await opts.upload(entity.id, file, index === 0);
    }
    toast.success(opts.savedMessage);
  } catch (e) {
    toast.warning(
      `${opts.savedMessage} ${translate(
        standaloneLocale(),
        "upload.partialFailure",
        {
          error: errorMessage(e),
        },
      )}`,
    );
  }
}
